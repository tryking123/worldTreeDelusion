import type { Ctx, Kits, P, U } from "./types";

// 所有攻击倍率均以本次命中的面板为准。生命支付不触发反伤，也不能自行致死。
function pay(c: Ctx, value: number): number {
  const before = c.h.GetHealth();
  c.h.SetHealth(Math.max(1, Math.floor(before - value)));
  return before - c.h.GetHealth();
}

function spend(c: Ctx, mana: number): boolean {
  if (c.h.GetMana() < mana) return false;
  c.h.SpendMana(mana, c.a);
  return true;
}

// 绝对力量的冷却从开启时起算。手动关闭、持续结束和死亡共用同一条收尾逻辑。
function endAbsolute(c: Ctx): void {
  if ((c.s.absolute ?? -1000) <= -1000) return;
  c.s.absolute = -1000;
  c.h.RemoveModifierByName("modifier_wtd_recast");
  c.a.EndCooldown();
  c.a.StartCooldown(Math.max(0, c.s.nextAbsolute - clock()));
}

function every(c: Ctx, key: string, interval: number): boolean {
  const remaining = (c.s[key] ?? interval) - c.dt;
  c.s[key] = remaining <= 0.001 ? interval : remaining;
  return remaining <= 0.001;
}

function active(c: Ctx, key: string): boolean {
  return (c.s[key] ?? -1000) > c.now;
}

function clock(): number {
  return GameRules.GetGameTime();
}

// 每个英雄实体独立计数，达到阈值的当次返回满层数。
function count(c: Ctx, key: string, max: number): number {
  const n = (c.s[key] ?? 0) + 1;
  c.s[key] = n >= max ? 0 : n;
  return n;
}

function inside(origin: P, aim: P, target: P, cosine: number): boolean {
  const dx = aim.x - origin.x, dy = aim.y - origin.y;
  const tx = target.x - origin.x, ty = target.y - origin.y;
  return dx * tx + dy * ty >= Math.sqrt((dx * dx + dy * dy) * (tx * tx + ty * ty)) * cosine;
}

function behind(c: Ctx): P {
  const p = c.pos(c.t);
  const f = c.t.GetForwardVector();
  return Vector(p.x - f.x * 105, p.y - f.y * 105, p.z);
}

function companions(c: Ctx): U[] {
  return FindUnitsInRadius(c.h.GetTeamNumber(), c.o, undefined, 1800, UnitTargetTeam.FRIENDLY,
    UnitTargetType.BASIC, UnitTargetFlags.NONE, FindOrder.CLOSEST, false)
    .filter(u => u.GetOwner() === c.h && c.alive(u));
}

function shock(c: Ctx, p: P, radius: number, power: number, stun: number, push: number): void {
  c.fx(p, radius, "earth");
  for (const u of c.enemies(p, radius)) {
    if (push > 0) c.move(u, c.toward(c.pos(u), p, -push));
    c.buff(u, stun, { stun: true });
    c.hit(u, power, "physical");
  }
}

function attributes(c: Ctx): number {
  return c.h.GetStrength() + c.h.GetAgility() + c.h.GetIntellect(false);
}

function all(value: number) {
  return { str: value, agi: value, int: value };
}

// 每次毒箭命中单独附着四跳，减速和冻结只刷新各自的持续时间。
function poison(c: Ctx): void {
  c.buff(c.t, 4, { move: -50, speed: -50 }, "venom");
  if (c.chance(20)) { c.fx(c.p, 90, "ice"); c.buff(c.t, 1, { stun: true }, "iceArrow"); }
  const damage = c.h.GetMaxHealth() * 0.04;
  c.repeat(4, 1, () => c.hit(c.t, damage));
}

// 攻击开始时先确定必中。取消前摇后，下一次攻击会重新判定并清除旧标记。
function beginBash(c: Ctx, chance: number): void {
  if (!c.job) return;
  const trigger = c.chance(chance);
  c.s.bashTarget = trigger ? c.t.entindex() : -1;
  c.buff(c.h, 2, { cannotMiss: trigger }, "trueStrike");
}

function landBash(c: Ctx, seconds: number): void {
  if (!c.job || c.s.bashTarget !== c.t.entindex()) return;
  c.s.bashTarget = -1;
  c.buff(c.h, 0.03, { cannotMiss: false }, "trueStrike");
  c.fx(c.p, 145, "earth");
  c.buff(c.t, seconds, { stun: true }, "bash");
  c.hit(c.t, c.ad * 2, "physical");
  c.mark("job");
}

function echo(c: Ctx, slot: number): void {
  if (c.h.PassivesDisabled() || !c.chance(Math.min(85, 10 + Math.floor(c.h.GetAgility() / 20)))) return;
  c.ready(slot);
  c.mark("combo");
  c.fx(c.pos(c.h), 180, "storm");
  if (slot === 3) c.s.lightEcho = 1;
}

function bladeDance(this: void, c: Ctx): void {
  if (!c.chance(23)) return;
  c.fx(c.pos(c.h), 275, "storm");
  c.aoe(c.pos(c.h), 275, c.h.GetAgility() + 2 * c.h.GetMaxMana());
}

function sacredLight(c: Ctx, power: number, healing: number): void {
  let patient: U = c.h;
  for (const u of c.allies(c.o, 700)) {
    if (u.GetHealth() * patient.GetMaxHealth() < patient.GetHealth() * u.GetMaxHealth()) patient = u;
  }
  c.fx(c.p, 135, "light");
  c.hit(c.t, power);
  c.heal(patient, healing);
  c.fx(c.pos(patient), 100, "heal");
}

function lostTenths(c: Ctx): number {
  return c.job ? Math.floor(10 - 10 * c.h.GetHealth() / c.h.GetMaxHealth()) : 0;
}

function bloodTier(c: Ctx): number {
  return Math.floor((100 - c.h.GetHealthPercent()) / 30);
}

function gainBlood(c: Ctx): void {
  const n = count(c, "blood", 20);
  if (n >= 2) c.mark("combo");
  if (n === 20) {
    c.fx(c.pos(c.h), 420, "blood");
    c.aoe(c.pos(c.h), 420, c.h.GetStrength() * 4, "physical");
    c.heal(c.h, c.h.GetMaxHealth() * 0.2);
  }
}

function beast(c: Ctx, kind: "wolf" | "dragon", at: P): void {
  const wolf = kind === "wolf";
  const attack = c.h.GetMaxMana() * (wolf ? 0.8 : 1.2);
  const duration = wolf ? 60 : 70;
  const pet = c.summon(at, duration, attack, c.h.GetMaxHealth() * (wolf ? 2 : 1.5), kind);
  const boost = { speed: c.h.GetAgility(), armor: c.h.GetAgility() * 0.2 };
  c.buff(pet, duration, boost);
  if ((c.h.FindAbilityByName("wtd_n014_r")?.GetLevel() ?? 0) > 0 && !c.h.PassivesDisabled() && c.chance(c.job ? 65 : 50)) {
    const shadow = c.summon(c.toward(at, c.o, -96), 24, attack, c.h.GetMaxHealth(), kind);
    // J13504、13514 两种影兽均有 40% 透明度，只有魔龙去掉红色分量。
    shadow.SetRenderAlpha(153);
    if (!wolf) shadow.SetRenderColor(0, 255, 255);
    c.buff(shadow, 24, boost);
    c.fx(c.pos(shadow), 145, "dark");
    if (c.job) c.mark("job");
  }
}

function transition(c: Ctx, stage: number): void {
  const buffs = [
    { health: 350, regen: 12 }, { speed: 85, move: 20 }, { spellAmp: 35, manaRegen: 16 },
    { health: 350, regen: 12, speed: 85, move: 20, spellAmp: 35, manaRegen: 16 },
  ];
  c.buff(c.h, stage === 3 ? 15 : 10, buffs[stage]);
  const power = [2 * c.ad, 2.5 * c.ad, 3 * c.sp, 3.5 * (c.ad + c.sp)][stage];
  c.fx(c.o, 420, (["earth", "storm", "ice", "light"] as const)[stage]);
  c.aoe(c.o, 420, power, stage < 2 ? "physical" : "magic");
  if (c.job && c.chance(20)) {
    c.ready(stage);
    c.fx(c.o, 190, "heal");
    c.mark("job");
  }
}

export const kits: Kits = {
  // 01 弓箭手
  H000: [
    { mode: "auto", cd: 16, mana: 0, icon: "viper_poison_attack",
      desc: "右键切换，强化普攻 5 秒。毒箭献祭 10% 最大生命，减速 50%，每秒造成自身最大生命 4% 的伤害，持续 4 秒，可叠加，20% 几率冻结 1 秒。火箭消耗一半当前魔法，追加消耗量 3 倍的伤害。冷却 16/17 秒，转职后 7/6 秒。",
      cast: c => {
        const fire = c.a.GetAutoCastState();
        const mana = c.h.GetMana() * 0.5;
        if (fire) spend(c, mana);
        else pay(c, c.h.GetMaxHealth() * 0.1);
        c.s.fire = fire ? 1 : 0;
        c.s.firePower = 3 * mana;
        c.s.enchant = c.now + 5;
        if (c.job) c.mark("job");
        c.fx(c.o, 160, fire ? "fire" : "dark");
      },
      hit: c => {
        if (!active(c, "enchant")) return;
        if (c.s.fire === 1) { c.fx(c.p, 80, "fire"); c.hit(c.t, c.s.firePower); }
        else poison(c);
        c.mark("combo");
      },
    },
    { mode: "passive", icon: "drow_ranger_marksmanship",
      desc: "攻击距离增加 200，基础攻击力提高 100%。",
      tick: c => {
        const damage = (c.h.GetBaseDamageMin() + c.h.GetBaseDamageMax()) * 0.5;
        c.buff(c.h, 0.5, { range: 200, attack: damage }, "passive");
      } },
    { mode: "self", cd: 20, mana: 80, radius: 700, icon: "drow_ranger_trueshot",
      desc: "周围 700 内队友获得自身攻击力 15% 的攻击加成，自己额外获得 20% 移速，持续 6 秒。",
      cast: c => {
        for (const u of c.allies(c.o, 700)) c.buff(u, 6, { attack: u.GetAverageTrueAttackDamage(undefined) * 0.15 }, "sharedSight");
        c.buff(c.h, 6, {move:20}, "stride");
        c.fx(c.o, 700, "light");
      } },
    { mode: "point", cd: 35, mana: 150, range: 1000, icon: "drow_ranger_multishot",
      desc: "反向撤步 300，0.6 秒后射出三支贯穿箭，距离 1000，造成 360% 攻击的物理伤害并眩晕 0.5 秒。同一敌人只命中一次。",
      cast: c => {
        c.move(c.h, c.toward(c.o, c.p, -300));
        c.later(0.6, () => {
          if (c.h.IsStunned() || c.h.IsSilenced()) return;
          const source = c.pos(c.h), seen: Record<number, boolean> = {};
          for (const angle of [-15, 0, 15]) {
            const end = c.toward(source, c.p, 1000, angle);
            c.repeat(5, 0.1, i => {
              const to = c.toward(source, end, 200 * i);
              const from = i === 1 ? source : c.toward(source, end, 200 * (i - 1));
              c.fx(to, 70, "ice");
              for (const u of c.line(from, to, 70)) {
                if (seen[u.entindex()]) continue;
                seen[u.entindex()] = true;
                c.buff(u, 0.5, { stun: true });
                c.hit(u, c.ad * 3.6, "physical");
              }
            });
          }
        });
      } },
  ],

  // 02 元素法师
  H007: [
    { mode: "point", cd: 7, mana: 20, range: 750, radius: 300, icon: "invoker_quas",
      desc: "对落点 300 内降下三次冰片，每片造成 85% 法力上限的魔法伤害。被同一轮冰片命中三次的敌人冻结 0.7 秒。",
      cast: c => {
        const counts: Record<number, number> = {};
        for (const t of [0.3, 0.7, 1.1]) c.later(t, () => {
          c.fx(c.p, 300, "ice");
          for (const u of c.enemies(c.p, 300)) {
            const id = u.entindex();
            counts[id] = (counts[id] ?? 0) + 1;
            if (counts[id] === 3) c.buff(u, 0.7, { stun: true });
            c.hit(u, c.sp * 0.85);
          }
        });
      } },
    { mode: "both", cd: 12, mana: 50, range: 650, radius: 300, icon: "invoker_exort",
      desc: "为敌人或队友套上火环。持续 5 秒，每秒灼烧周围 300 内敌人，造成 55% 法力上限的魔伤。载体死亡时火环留在原地。",
      cast: c => {
        let at = c.p;
        c.repeat(5, 1, () => {
          if (c.alive(c.t)) at = c.pos(c.t);
          c.fx(at, 300, "fire");
          for (const u of c.enemies(at, 300)) c.hit(u, c.sp * 0.55);
        });
      } },
    { mode: "enemy", cd: 15, mana: 100, range: 750, icon: "invoker_emp",
      desc: "造成 140% 法力上限的魔伤，降低 12 点魔抗 4 秒。施放冰、火、暗、光时有 10% 几率重置该技能冷却，每 20 敏捷提高 1 个百分点，最多 85%。",
      afterCast: (c, slot) => { if (slot !== 3) echo(c, slot); },
      cast: c => {
        c.fx(c.p, 130, "dark"); c.hit(c.t, c.sp * 1.4); c.buff(c.t, 4, { magicResist: -12 }, "sharedDark");
      } },
    { mode: "self", cd: 40, mana: 300, radius: 650, icon: "invoker_sun_strike",
      desc: "支付 300 法力蓄力，0.5 秒后可免费提前释放，2 秒时自动释放。周围 650 内造成法力上限 200% 加每秒蓄力 250% 的魔伤，移动、眩晕或沉默会打断。转职后蓄力期间无敌，三属性各增加 750，持续 7.5 秒，可叠加。",
      cast: c => {
        if ((c.s.lightEnd ?? 0) !== 0) { c.a.EndCooldown(); c.s.release = 1; return; }
        const lightEnd = c.now + 2.25;
        c.s.release = 0; c.s.lightEnd = lightEnd; c.s.lightEcho = 0;
        c.h.AddNewModifier(c.h, c.a, "modifier_wtd_recast", { duration: 2.25 });
        if (c.job) {
          c.buff(c.h, 2.1, { invulnerable: true }, "lightGuard");
          c.buff(c.h, 7.5, all(750), DoUniqueString("harmony"));
          c.fx(c.o, 230, "light");
          c.mark("job");
        }
        c.a.EndCooldown(); c.a.StartCooldown(0.5);
        c.repeat(8, 0.25, i => {
          if (c.s.lightEnd !== lightEnd) return;
          const interrupted = c.h.IsStunned() || c.h.IsSilenced() || c.dist(c.o, c.pos(c.h)) > 36;
          if (!interrupted && i < 8 && (i < 2 || c.s.release === 0)) {
            c.fx(c.o, 65 + i * 62, "light");
            return;
          }
          c.s.lightEnd = 0;
          c.h.RemoveModifierByName("modifier_wtd_recast");
          if (c.job) c.buff(c.h, 0.03, { invulnerable: false }, "lightGuard");
          c.cooldown(3, 40);
          if (!interrupted) {
            c.fx(c.o, 650, "light");
            c.aoe(c.o, 650, c.h.GetMaxMana() * (2 + 0.625 * i));
            echo(c, 3);
          }
        });
      },
      death: c => {
        if ((c.s.lightEnd ?? 0) === 0) return;
        c.s.lightEnd = 0;
        c.h.RemoveModifierByName("modifier_wtd_recast");
        c.a.StartCooldown(40);
      } },
  ],

  // 03 刀客
  O004: [
    { mode: "self", cd: 15, mana: 0, radius: 350, icon: "troll_warlord_whirling_axes_melee",
      desc: "消耗当前生命的 10%，震退周围 350 内敌人并眩晕 2 秒，造成所耗生命加 700% 敏捷的物伤。转职后自身和敌人各损失一半当前生命。",
      cast: c => {
        const paid = pay(c, c.h.GetHealth() * (c.job ? 0.5 : 0.1));
        if (c.job) {
          for (const u of c.enemies(c.o, 350)) u.SetHealth(Math.max(1, Math.floor(u.GetHealth() / 2)));
          c.mark("job");
        }
        shock(c, c.o, 350, paid + c.h.GetAgility() * 7, 2, 125);
      } },
    { mode: "self", cd: 1, mana: 0, icon: "troll_warlord_berserkers_rage",
      desc: "切换双刀。开启时提高 100 攻速，普攻回复实际伤害的 40%，每秒失去生命上限的 3%。",
      cast: c => { c.s.dual = 1 - (c.s.dual ?? 0); c.fx(c.o, 145, c.s.dual === 1 ? "blood" : "light"); },
      tick: c => { if (c.s.dual === 1) { c.buff(c.h, 0.4, { speed: 100 }); pay(c, c.h.GetMaxHealth() * 0.03 * c.dt); } },
      hit: c => { if (c.s.dual === 1) c.heal(c.h, c.amount * 0.4); },
      death: c => { c.s.dual = 0; } },
    { mode: "passive", icon: "axe_counter_helix", radius: 325,
      desc: "受普攻时 17% 几率反击周围 325 内敌人，每 80 敏捷提高 1 个百分点。造成已损生命 50% 加 350% 敏捷的物伤，间隔 0.2 秒。转职后取消间隔并眩晕 0.33 秒。",
      hurt: c => {
        if ((!c.job && active(c, "counter")) || !c.chance(17 + Math.floor(c.h.GetAgility() / 80))) return;
        c.s.counter = c.now + 0.2; c.fx(c.o, 325, "blood");
        if (c.job) {
          for (const u of c.enemies(c.o, 325)) c.buff(u, 0.33, { stun: true });
          c.mark("job");
        }
        c.aoe(c.o, 325, (c.h.GetMaxHealth() - c.h.GetHealth()) * 0.5 + c.h.GetAgility() * 3.5, "physical");
      } },
    { mode: "self", cd: 50, mana: 75, icon: "troll_warlord_battle_trance",
      desc: "生命暂降至 1 点。7 秒内抵挡不超过生命上限的单次伤害，结束后至少恢复到施法前的生命值。",
      cast: c => {
        const hp = c.h.GetHealth(); c.s.bloodBlade = c.now + 7;
        c.h.SetHealth(1); c.fx(c.o, 230, "blood");
        c.later(7, () => c.heal(c.h, Math.max(0, hp - c.h.GetHealth())));
      },
      block: c => active(c, "bloodBlade") && c.amount <= c.h.GetMaxHealth() ? c.amount : 0,
      death: c => { c.s.bloodBlade = -1000; } },
  ],

  // 04 精灵使者
  H00B: [
    { mode: "self", cd: 20, mana: 30, radius: 600, icon: "invoker_alacrity",
      desc: "周围 600 内队友获得施法者 50% 智力的攻击与等同智力的魔法上限，持续 15 秒。期间自身普攻有 30% 几率引雷，造成法力上限 60% 的伤害。转职后每秒额外恢复 2500 生命。",
      cast: c => {
        c.s.thunder = c.now + 15;
        const intellect = c.h.GetIntellect(false);
        for (const u of c.allies(c.o, 600)) c.buff(u, 15, { attack: intellect * 0.5, mana: intellect, regen: c.job ? 2500 : 0 });
        if (c.job) c.mark("job");
        c.fx(c.o, 600, "storm");
      },
      hit: c => { if (active(c, "thunder") && c.chance(30)) { c.fx(c.p, 120, "storm"); c.hit(c.t, c.h.GetMaxMana() * 0.6); } } },
    { mode: "self", cd: 25, mana: 60, radius: 600, icon: "abaddon_aphotic_shield",
      desc: "周围 600 内队友获得 1.5 倍法力上限的护盾与施法者智力 10% 的护甲，持续 15 秒。期间自己受击有 30% 几率电击攻击者。转职后额外增加 600 护甲。",
      cast: c => {
        c.s.angel = c.now + 15;
        const armor = Math.floor(c.h.GetIntellect(false) / 10) + (c.job ? 600 : 0);
        for (const u of c.allies(c.o, 600)) { c.shield(u, 15, c.sp * 1.5); c.buff(u, 15, { armor }); }
        if (c.job) c.mark("job");
        c.fx(c.o, 600, "light");
      },
      hurt: c => { if (active(c, "angel") && c.chance(30)) { c.fx(c.p, 110, "storm"); c.hit(c.t, c.h.GetMaxMana() * 0.7); } } },
    { mode: "self", cd: 30, mana: 120, radius: 600, icon: "enchantress_natures_attendants",
      desc: "祝福周围 600 内队友 15 秒，三属性各增加施法者智力的 50%，转职后提升至 125%。",
      cast: c => {
        c.fx(c.o, 600, "heal");
        // 刷新祝福时剔除自身上一份加成，避免重置冷却后无限自乘。
        const intellect = c.h.GetIntellect(false) - (active(c, "blessing") ? c.s.blessingInt : 0);
        const value = Math.floor(intellect * (c.job ? 1.25 : 0.5));
        c.s.blessingInt = value; c.s.blessing = c.now + 15;
        for (const u of c.allies(c.o, 600)) c.buff(u, 15, all(value));
        if (c.job) c.mark("job");
      } },
    { mode: "point", range: 650, cd: 60, mana: 400, radius: 600, icon: "juggernaut_healing_ward",
      desc: "召唤图腾 10 秒，吸引周围敌人并激励队友 5 秒。每 3 秒为范围内英雄回复 2 倍法力上限的生命与 60 法力。",
      cast: c => {
        const ward = c.summon(c.p, 10, 1, c.h.GetMaxMana() * 8, "ward");
        c.buff(ward, 10, { root: true });
        for (const u of c.enemies(c.p, 600)) u.MoveToTargetToAttack(ward);
        for (const u of c.allies(c.p, 600)) c.buff(u, 5, { speed: 100, move: 25 });
        c.repeat(3, 3, () => {
          if (!c.alive(ward)) return;
          c.fx(c.p, 600, "heal");
          for (const u of c.allies(c.p, 600)) { c.heal(u, 2 * c.sp); u.GiveMana(60); }
        });
      } },
  ],

  // 05 盾牌守卫
  H006: [
    { mode: "point", cd: 6, mana: 35, range: 500, radius: 400, icon: "mars_gods_rebuke",
      desc: "正前方 120° 举盾 1.2 秒，格挡一半正面伤害，扇扫 400 内敌人造成 160% 攻击加格挡值的物伤并眩晕 0.6 秒，附伤上限 1 倍攻击。转职后扇扫改为纯粹伤害，受击反弹等额纯粹伤害，每 40 秒可重生一次。",
      cast: c => {
        c.s.guardX = c.p.x; c.s.guardY = c.p.y; c.s.guard = c.now + 1.2; c.s.blocked = 0;
        c.buff(c.h, 1.2, { root: true, disarm: true, silence: true });
        c.later(1.2, () => {
          if (c.h.IsStunned()) return;
          const bonus = Math.min(c.s.blocked, c.ad * (c.s.stance === 2 ? 2 : 1));
          c.fx(c.toward(c.o, c.p, 200), 280, "earth");
          for (const u of c.enemies(c.o, 400)) {
            if (!inside(c.o, c.p, c.pos(u), 0.5)) continue;
            c.buff(u, 0.6, { stun: true }); c.hit(u, c.ad * 1.6 + bonus, c.job ? "pure" : "physical");
            if (c.job) c.mark("job");
          }
        });
      },
      hurt: c => {
        if (!c.job) return;
        c.fx(c.p, 135, "earth");
        c.hit(c.t, c.amount * (c.s.stance === 2 ? 3 : 1), "pure");
        c.mark("job");
      },
      death: c => {
        if (!c.job || (c.perm.shieldRebirth ?? -1000) > c.now) return;
        c.perm.shieldRebirth = c.now + 40;
        c.perm.returnFromShield = 1;
        c.perm.shieldX = c.o.x; c.perm.shieldY = c.o.y; c.perm.shieldZ = c.o.z;
        c.h.SetTimeUntilRespawn(1);
        c.fx(c.o, 275, "heal");
        c.mark("job");
      },
      tick: c => {
        if (c.perm.returnFromShield !== 1) return;
        c.perm.returnFromShield = 0;
        FindClearSpaceForUnit(c.h, Vector(c.perm.shieldX, c.perm.shieldY, c.perm.shieldZ), true);
        c.fx(c.pos(c.h), 225, "heal");
      },
      block: c => {
        if (!active(c, "guard") || !inside(c.o, Vector(c.s.guardX, c.s.guardY, c.o.z), c.pos(c.t), 0.5)) return 0;
        c.s.blocked += c.amount * 0.5;
        return c.amount * 0.5;
      } },
    { mode: "self", cd: 2, mana: 0, icon: "mars_bulwark",
      desc: "在守势、攻势、反击间循环。守势减伤 10%，攻势普攻附加 25% 攻击的物伤，反击使巨盾附伤上限升至双倍。",
      cast: c => {
        c.s.stance = ((c.s.stance ?? 0) + 1) % 3;
        c.fx(c.o, 200, c.s.stance === 1 ? "fire" : c.s.stance === 2 ? "storm" : "earth");
      },
      block: c => (c.s.stance ?? 0) === 0 ? c.amount * 0.1 : 0,
      hit: c => { if (c.s.stance === 1) c.hit(c.t, c.ad * 0.25, "physical"); } },
    { mode: "ally", cd: 14, mana: 50, range: 600, icon: "omniknight_purification",
      desc: "为友方英雄施加其生命上限 12% 的护盾，持续 4 秒。耗尽或自然到期时回复其生命上限的 5%。",
      cast: c => {
        const hp = c.t.GetMaxHealth(); c.fx(c.p, 140, "heal");
        c.shield(c.t, 4, hp * 0.12, () => { if (c.alive(c.t)) c.heal(c.t, hp * 0.05); });
      } },
    { mode: "self", cd: 40, mana: 50, icon: "mars_arena_of_blood",
      desc: "消耗 50 法力，8 秒内普攻对目标与其 250 内敌人附加 65% 攻击的物伤，自身承伤增加 15%。可免费提前关闭。",
      cast: c => {
        if ((c.s.absolute ?? -1000) > -1000) { endAbsolute(c); return; }
        const absoluteEnd = c.now + 8;
        c.s.absolute = absoluteEnd; c.s.nextAbsolute = c.now + 40;
        c.h.AddNewModifier(c.h, c.a, "modifier_wtd_recast", { duration: 8.25 });
        c.fx(c.o, 250, "fire"); c.a.EndCooldown();
        c.later(8, () => { if (c.s.absolute === absoluteEnd) endAbsolute(c); });
      },
      hit: c => { if (active(c, "absolute")) c.aoe(c.p, 250, c.ad * 0.65, "physical"); },
      tick: c => { if (active(c, "absolute")) c.buff(c.h, 0.35, { incoming: 15 }); },
      death: c => endAbsolute(c) },
  ],

  // 06 枪客
  H00C: [
    { mode: "point", range: 700, cd: 15, mana: 15, radius: 300, icon: "phantom_lancer_phantom_edge",
      desc: "向指定位置冲锋，扫开周围 300 内敌人，造成 4 倍攻击的物伤并眩晕 2 秒。",
      cast: c => { c.move(c.h, c.p); shock(c, c.pos(c.h), 300, 4 * c.ad, 2, 140); } },
    { mode: "passive", icon: "sven_great_cleave",
      desc: "普攻穿透目标后方 300 距离，造成 130% 攻击的物伤。连续攻击相同目标时每次额外增加 10% 攻击，最多 10 层，15 秒内有效。",
      hit: c => {
        if (!active(c, "wound") || c.s.wounded !== c.t.entindex()) c.s.wounds = 0;
        c.s.wound = c.now + 15; c.s.wounded = c.t.entindex(); c.s.wounds = Math.min(10, c.s.wounds + 1);
        for (const u of c.line(c.p, c.toward(c.p, c.o, -300), 110)) if (u !== c.t) c.hit(u, c.ad * 1.3, "physical");
        c.hit(c.t, c.ad * c.s.wounds * 0.1, "physical");
      } },
    { mode: "passive", icon: "slardar_bash",
      desc: "普攻有 20% 几率突刺，附加 2 倍攻击的物伤、眩晕 1 秒并击退 150。无双期间跟进目标。转职后普攻另有 25% 几率打出 2.5 倍暴击，突刺成功可格挡下一次物理伤害。",
      block: c => {
        if (!c.job || !c.isPhysical || c.s.spearGuard !== 1) return 0;
        c.s.spearGuard = 0; c.fx(c.o, 175, "light"); c.mark("job");
        return c.amount;
      },
      hit: c => {
        if (c.job && c.chance(25)) {
          c.fx(c.p, 110, "blood"); c.hit(c.t, c.ad * 1.5, "physical"); c.mark("job");
        }
        if (!c.chance(20) || !c.alive(c.t)) return;
        if (c.job) c.s.spearGuard = 1;
        c.move(c.t, c.toward(c.p, c.o, -150));
        if (active(c, "warrior")) c.move(c.h, c.toward(c.pos(c.t), c.o, 100));
        c.buff(c.t, 1, { stun: true }); c.hit(c.t, c.ad * 2, "physical");
      } },
    { mode: "enemy", cd: 30, mana: 80, range: 450, icon: "ursa_overpower",
      desc: "锁定目标冲上前攻击，10 秒内获得 400 攻速与 4 倍敏捷的攻击，突刺时跟进。转职后攻击加成提高至 10 倍敏捷。",
      cast: c => {
        c.s.warrior = c.now + 10; c.move(c.h, c.toward(c.p, c.o, 95));
        c.buff(c.h, 10, { attack: c.h.GetAgility() * (c.job ? 10 : 4), speed: 400 });
        c.h.MoveToTargetToAttack(c.t);
        if (c.job) c.mark("job");
      } },
  ],

  // 07 剑客
  O000: [
    { mode: "self", cd: 20, jobCd: 7, mana: 0, radius: 275, icon: "juggernaut_blade_fury",
      desc: "消耗所有法力，5 秒内提升 500 护甲，每秒对周围 275 内造成 150% 敏捷加 3 倍所耗法力的伤害。转职后冷却降至 7 秒，风暴可触发剑舞者，结束恢复一半魔法上限。",
      cast: c => {
        const mana = c.h.GetMana(); c.h.SetMana(0); c.buff(c.h, 5, { armor: 500 });
        if (c.job) { c.mark("job"); }
        c.repeat(5, 1, i => {
          const at = c.pos(c.h);
          c.fx(at, 275, "fire");
          c.aoe(at, 275, c.h.GetAgility() * 1.5 + mana * 3);
          if (c.job) {
            bladeDance(c);
            if (i === 5) { c.h.GiveMana(c.h.GetMaxMana() / 2); c.fx(at, 185, "heal"); }
          }
        });
      } },
    { mode: "enemy", cd: 12, mana: 20, range: 650, icon: "juggernaut_omni_slash",
      desc: "斩击指定敌人及附近其他敌人 4 次，每次造成等同攻击加法力上限的物伤。附近没有其他敌人时继续斩击原目标。",
      cast: c => {
        let at = c.p, last = c.t;
        c.repeat(4, 0.2, i => {
          const targets = c.enemies(at, 400);
          const target = i === 1 && c.alive(last) ? last : targets.find(u => u !== last) ?? targets[0];
          if (!target || !c.alive(target)) return;
          last = target; at = c.pos(target); c.move(c.h, c.toward(at, c.pos(c.h), 95));
          c.fx(at, 145, "light"); c.hit(target, c.ad + c.sp, "physical");
        });
      } },
    { mode: "passive", icon: "juggernaut_blade_dance",
      desc: "普攻有 23% 几率触发剑舞者，对周围 275 内造成敏捷加 2 倍魔法上限的伤害。", hit: bladeDance },
    { mode: "passive", icon: "juggernaut_trinity", desc: "永久增加 300 敏捷，前五转每次再增加 140，最高 1000。",
      stats: { agi: 300 },
      growth: c => {
        c.buff(c.h, -1, { agi: 300 + 140 * Math.min(5, c.rebirth) }, "passive");
        if (c.rebirth > 0) { c.fx(c.o, 130, "storm"); c.mark("rebirth"); }
      } },
  ],

  // 08 黯夜牧师
  O001: [
    { mode: "enemy", cd: 5, mana: 30, range: 700, icon: "dazzle_shadow_wave",
      desc: "打击敌人并治疗周围 700 内生命比例最低的队友。另有 25% 几率普攻触发神圣之光，伤害和治疗等于魔法上限。转职后每损失 10% 生命增加 5 个百分点。",
      cast: c => sacredLight(c, c.sp * 2.1, c.sp * 0.8),
      hit: c => {
        const lost = lostTenths(c);
        if (!c.chance(25 + 5 * lost)) return;
        sacredLight(c, c.h.GetMaxMana(), c.h.GetMaxMana());
        if (lost > 0) c.mark("job");
      } },
    { mode: "self", cd: 2, mana: 0, radius: 500, icon: "witch_doctor_voodoo_restoration",
      desc: "开关光环。每秒花费 8 法力恢复周围 500 内友方英雄 12% 法力上限的生命，法力不足时自动关闭。",
      cast: c => { c.s.aura = 1 - (c.s.aura ?? 0); c.s.pulse = 1; if (c.s.aura === 1) c.a.EndCooldown(); },
      tick: c => {
        if (c.s.aura !== 1 || !every(c, "pulse", 1)) return;
        if (!spend(c, 8)) { c.s.aura = 0; c.a.StartCooldown(2); return; }
        c.fx(c.o, 500, "heal");
        for (const u of c.allies(c.o, 500)) c.heal(u, c.sp * 0.12);
      },
      death: c => { c.s.aura = 0; } },
    { mode: "self", cd: 9, mana: 0, radius: 450, icon: "huskar_life_break",
      desc: "生命过半且附近有敌人时，献祭生命上限的 8%，对周围 450 内敌人造成 260% 法力上限的魔伤并眩晕 0.5 秒。",
      cast: c => {
        const victims = c.enemies(c.o, 450);
        if (c.h.GetHealthPercent() <= 50 || victims.length === 0) { c.ready(2); return; }
        pay(c, c.h.GetMaxHealth() * 0.08); c.fx(c.o, 450, "blood");
        for (const u of victims) { c.buff(u, 0.5, { stun: true }); c.hit(u, c.sp * 2.6); }
      } },
    { mode: "ally", cd: 38, mana: 100, range: 650, radius: 400, icon: "dazzle_shallow_grave",
      desc: "为队友恢复 18% 生命上限并对其周围 400 内敌人造成 3 倍法力上限的魔伤。普攻有 4% 几率回满自身生命魔法，转职后每损失 10% 生命增加 1 个百分点。",
      hit: c => {
        const lost = lostTenths(c);
        if (!c.chance(4 + lost)) return;
        c.heal(c.h, c.h.GetMaxHealth()); c.h.GiveMana(c.h.GetMaxMana()); c.fx(c.o, 230, "heal");
        if (lost > 0) c.mark("job");
      },
      cast: c => { c.heal(c.t, c.t.GetMaxHealth() * 0.18); c.fx(c.p, 400, "heal"); c.aoe(c.p, 400, c.sp * 3); } },
  ],

  // 09 巫妖
  U000: [
    { mode: "point", range: 700, cd: 12, mana: 20, radius: 360, icon: "alchemist_acid_spray",
      desc: "持续 8 秒的毒雾每秒降低敌人 8 点护甲并造成法力上限 25% 的魔伤。转职后额外削减英雄 65% 护甲。",
      cast: c => {
        const armor: Record<number, number> = {};
        c.repeat(8, 1, () => {
          c.fx(c.p, 360, "dark");
          for (const u of c.enemies(c.p, 360)) {
            const key = u.entindex();
            if (armor[key] === undefined) {
              armor[key] = c.job && u.IsHero() ? 0.65 * Math.max(0, u.GetPhysicalArmorValue(false)) : 0;
            }
            c.buff(u, 1.15, { armor: -8 - armor[key] });
            if (armor[key] > 0) c.mark("job");
            c.hit(u, c.h.GetMaxMana() * 0.25);
          }
        });
      } },
    { mode: "point", range: 700, cd: 12, mana: 40, radius: 550, icon: "bane_enfeeble",
      desc: "令区域内敌人迷乱 8 秒，攻击力降低法力上限的 40%，有 35% 几率丢失攻击。被其攻击时反噬法力上限 80% 的伤害。转职后额外削减 65% 攻击力。",
      cast: c => {
        c.fx(c.p, 550, "dark");
        for (const u of c.enemies(c.p, 550)) {
          const loss = c.job ? 0.65 * (u.GetBaseDamageMin() + u.GetBaseDamageMax()) * 0.5 : 0;
          c.s["delusion" + u.entindex()] = c.now + 8;
          c.buff(u, 8, { attack: -c.sp * 0.4 - loss, miss: 35 });
          if (c.job) c.mark("job");
        }
      },
      hurt: c => { if (active(c, "delusion" + c.t.entindex())) c.hit(c.t, c.sp * 0.8); } },
    { mode: "point", range: 700, cd: 25, mana: 80, radius: 600, icon: "witch_doctor_maledict",
      desc: "诅咒敌人，立即造成其当前生命 25% 的伤害，最高 6 倍法力上限，并令其在 11 秒内受到的伤害提升 18%。",
      cast: c => {
        c.fx(c.p, 600, "blood");
        for (const u of c.enemies(c.p, 600)) { c.hit(u, Math.min(c.sp * 6, u.GetHealth() * 0.25)); c.buff(u, 11, { incoming: 18 }); }
      } },
    { mode: "point", range: 700, cd: 50, mana: 400, radius: 600, icon: "witch_doctor_death_ward",
      desc: "召唤巫毒图腾 15 秒。每 0.5 秒射击 600 范围内最多八名敌人，每发造成 40% 法力上限的物伤。",
      cast: c => {
        const ward = c.summon(c.p, 15, 1, c.h.GetMaxMana() * 8, "ward");
        c.buff(ward, 15, { root: true, disarm: true });
        c.repeat(30, 0.5, () => {
          if (!c.alive(ward)) return;
          for (const u of c.enemies(c.p, 600).slice(0, 8)) { c.fx(c.pos(u), 65, "dark"); c.hit(u, c.sp * 0.4, "physical"); }
        });
      } },
  ],

  // 10 暗夜使者
  E006: [
    { mode: "self", cd: 40, mana: 50, icon: "visage_summon_familiars",
      desc: "召唤一只死亡幽魂 70 秒，拥有自身双倍生命和法力上限一半的攻击，并获得 5 护甲与 45 攻速。",
      cast: c => { const u = c.summon(c.o, 70, c.sp * 0.5, c.h.GetMaxHealth() * 2, "spirit"); c.buff(u, 70, { armor: 5, speed: 45 }); } },
    { mode: "self", cd: 20, mana: 60, radius: 450, icon: "broodmother_spin_web",
      desc: "召回附近幽魂，施展随身蛛丝阵 10 秒。每秒造成法力上限 30% 的伤害，有 35% 几率缠绕敌人 3 秒。",
      cast: c => {
        for (const u of companions(c)) c.move(u, c.o);
        c.repeat(10, 1, () => {
          const at = c.pos(c.h); c.fx(at, 450, "dark");
          for (const u of c.enemies(at, 450)) { if (c.chance(35)) c.buff(u, 3, { root: true }); c.hit(u, c.sp * 0.3); }
        });
      } },
    { mode: "self", cd: 28, mana: 70, icon: "lich_sinister_gaze",
      desc: "将 70% 基础力量转换为两倍智力，持续 20 秒。转职后保留力量。",
      cast: c => {
        const strength = Math.floor(c.h.GetBaseStrength() * 0.7);
        c.buff(c.h, 20, { str: c.job ? 0 : -strength, int: strength * 2 });
        c.fx(c.o, 200, "blood");
        if (c.job) c.mark("job");
      } },
    { mode: "self", cd: 1, mana: 100, icon: "terrorblade_metamorphosis",
      desc: "消耗 100 法力开启魔神附身，关闭免费。附身期间普攻每次消耗 8 法力，附加最大法力值 50% 的魔法伤害，转职后提升至 100%。",
      cast: c => {
        c.s.demon = 1 - (c.s.demon ?? 0);
        if (c.s.demon === 1) c.h.AddNewModifier(c.h, c.a, "modifier_wtd_recast", {});
        else c.h.RemoveModifierByName("modifier_wtd_recast");
        c.fx(c.o, 200, c.s.demon === 1 ? "dark" : "light");
      },
      hit: c => {
        if (c.s.demon !== 1 || !spend(c, 8)) return;
        c.fx(c.p, 140, "dark"); c.hit(c.t, c.h.GetMaxMana() * (c.job ? 1 : 0.5));
        if (c.job) c.mark("job");
      },
      death: c => { c.s.demon = 0; c.h.RemoveModifierByName("modifier_wtd_recast"); } },
  ],

  // 11 刺客
  E007: [
    { mode: "enemy", range: 800, cd: 9, mana: 10, icon: "phantom_assassin_stifling_dagger",
      desc: "毒镖造成 3 倍敏捷的伤害，降低 35% 移速与 60 攻速 3 秒。期间可免费再次对同一敌人施放，移至背后并获得 150 攻速 3 秒。",
      cast: c => {
        if (active(c, "dartEnd")) {
          c.a.RefundManaCost(); c.a.EndCooldown();
          if (active(c, "dart") && c.s.dartId !== c.t.entindex()) return;
          if (active(c, "dart")) {
            c.move(c.h, behind(c));
            c.fx(c.pos(c.h), 165, "dark"); c.mark("combo");
            c.buff(c.h, 3, { speed: 150 }); c.h.MoveToTargetToAttack(c.t);
          }
          c.h.RemoveModifierByName("modifier_wtd_recast");
          c.s.dart = -1000; c.a.StartCooldown(c.s.dartEnd - c.now);
          return;
        }
        c.s.dart = c.now + 3; c.s.dartId = c.t.entindex(); c.s.dartEnd = c.now + 9;
        c.a.EndCooldown();
        c.h.AddNewModifier(c.h, c.a, "modifier_wtd_recast", { duration: 3 });
        c.buff(c.t, 3, { move: -35, speed: -60 });
        c.hit(c.t, c.h.GetAgility() * (c.chance(30) ? 10.5 : 3));
        const until = c.s.dart;
        c.later(3, () => { if (c.s.dart === until) { c.s.dart = -1000; c.a.StartCooldown(6); } });
      },
      death: c => {
        if ((c.s.dart ?? -1000) > -1000) c.a.StartCooldown(Math.max(0, c.s.dartEnd - c.now));
        c.s.dart = -1000;
      } },
    { mode: "passive", icon: "riki_backstab",
      desc: "背后普攻附加 80% 攻击的物伤。每次命中有 20% 几率闪到目标背后。",
      hit: c => {
        if (!c.alive(c.t)) return;
        const p = behind(c);
        if (inside(c.p, p, c.o, 0.5)) c.hit(c.t, c.ad * 0.8, "physical");
        if (c.chance(20)) c.move(c.h, p);
      } },
    { mode: "passive", icon: "phantom_assassin_blur", stats: { evasion: 50 },
      desc: "获得 50% 闪避，转职后提高至 80%。转职后攻击另有 10% 几率追加敌人生命上限 100% 的魔伤，对英雄、远古和首领减半。",
      growth: c => {
        if (!c.job) return;
        c.buff(c.h, -1, { evasion: 80 }, "passive"); c.fx(c.o, 145, "dark"); c.mark("job");
      },
      hit: c => {
        if (!c.job || !c.alive(c.t) || !c.chance(10)) return;
        const boss = c.t.IsHero() || c.t.IsAncient() || c.t.IsBoss() || c.t.IsBossCreature();
        c.fx(c.p, 175, "blood"); c.hit(c.t, c.t.GetMaxHealth() * (boss ? 0.5 : 1));
        c.mark("job");
      } },
    { mode: "passive", icon: "phantom_assassin_coup_de_grace",
      desc: "普攻有 15% 几率打出 5.5 倍攻击的物伤。毒镖有 30% 几率造成 3.5 倍伤害。",
      hit: c => { if (c.chance(15)) { c.fx(c.p, 160, "blood"); c.hit(c.t, c.ad * 4.5, "physical"); } } },
  ],

  // 12 恶魔猎手
  E008: [
    { mode: "self", cd: 20, mana: 20, icon: "terrorblade_conjure_image",
      desc: "制造两个拥有自身 50% 攻击的分身，承受双倍伤害，持续 16 秒。转职后制造五个分身，攻击和承伤均为 100%。",
      cast: c => {
        for (let i = 0; i < (c.job ? 5 : 2); i++) c.clone(c.o, 16, c.job ? 100 : 50, c.job ? 100 : 200);
        if (c.job) { c.fx(c.o, 285, "dark"); c.mark("job"); }
      } },
    { mode: "passive", radius: 300, icon: "doom_bringer_scorched_earth",
      desc: "黑焰每 0.4 秒灼烧周围 300 内敌人，造成 50% 敏捷的魔伤，转职后提高至 200%。",
      tick: c => {
        // 运行时每 0.25 秒检查，余量保留到下一周期，以延时补足精确的 0.4 秒。
        if (c.s.flame === undefined) c.s.flame = c.now + 0.4;
        if (c.s.flame - c.now > c.dt + 0.001) return;
        if (c.s.flame < c.now - c.dt) c.s.flame = c.now;
        const delay = Math.max(0.01, Math.min(c.dt, c.s.flame - c.now));
        c.s.flame += 0.4;
        c.later(delay, () => {
          const center = c.pos(c.h), foes = c.enemies(center, 300);
          if (foes.length === 0 || c.h.PassivesDisabled()) return;
          c.fx(center, 300, "fire");
          for (const u of foes) c.hit(u, c.h.GetAgility() * (c.job ? 2 : 0.5));
          c.mark("combo");
          if (c.job) c.mark("job");
        });
      } },
    { mode: "passive", icon: "troll_warlord_fervor",
      desc: "每次普攻叠加 10 攻速。第 8 次命中时释放狂热，眩晕目标 1 秒并清空攻速层数。",
      hit: c => {
        const n = count(c, "zeal", 8);
        if (n === 8) { c.fx(c.p, 140, "storm"); c.buff(c.t, 1, { stun: true }); }
        c.buff(c.h, -1, { speed: n === 8 ? 0 : n * 10 }, "zeal");
        c.mark("combo", 2);
      } },
    { mode: "enemy", range: 600, cd: 50, jobCd: 30, mana: 85, icon: "terrorblade_reflection",
      desc: "召唤拥有敌人 150% 攻击力的幻影反击目标 18 秒，幻影承受双倍伤害。转职后冷却 30 秒，复制 300% 攻击，承伤 100%。",
      cast: c => {
        const attack = c.t.GetAverageTrueAttackDamage(undefined) * (c.job ? 3 : 1.5);
        const copy = c.summon(c.p, 18, Math.max(1, attack), c.t.GetMaxHealth(), "spirit");
        if (c.job) { c.mark("job"); }
        else c.buff(copy, 18, { incoming: 100 });
        copy.MoveToTargetToAttack(c.t);
      } },
  ],

  // 13 魔剑士
  H00P: [
    { mode: "self", cd: 12, mana: 20, radius: 450, icon: "abyssal_underlord_firestorm",
      desc: "在周围 450 内依次落下十道火焰，各自对小范围敌人造成 60% 攻击加 30% 法力上限的魔伤并眩晕 0.3 秒。",
      cast: c => {
        c.repeat(10, 0.13, i => {
          const center = c.pos(c.h);
          const list = c.enemies(center, 450);
          const at = list.length > 0 ? c.pos(list[(i - 1) % list.length]) : c.toward(center, Vector(center.x + 1, center.y, center.z), 250, i * 36);
          c.fx(at, 125, "fire");
          for (const u of c.enemies(at, 125)) { c.buff(u, 0.3, { stun: true }); c.hit(u, 0.6 * c.ad + 0.3 * c.sp); }
        });
      } },
    { mode: "passive", stats: { attack: 170, speed: -50 }, icon: "sven_gods_strength",
      desc: "增加 170 攻击，攻速降低 50。每击杀 10 名敌人永久增加 1 点攻击。转职后不再减速，造成伤害时有 12.5% 几率对周围 500 内造成全属性之和 2 倍加最大魔法值的雷击。",
      growth: c => {
        c.buff(c.h, -1, { attack: 170, speed: c.job ? 0 : -50 }, "passive");
        c.mark("combo");
        if (c.job) { c.fx(c.o, 165, "storm"); c.mark("job"); }
      },
      damage: c => {
        if (!c.job || c.s.lightning === 1 || c.amount <= 1 || !c.chance(12.5)) return;
        c.fx(c.o, 400, "storm");
        c.later(0.11, () => {
          c.s.lightning = 1;
          c.aoe(c.o, 500, 2 * attributes(c) + c.h.GetMaxMana());
          c.s.lightning = 0;
          c.mark("job");
        });
      },
      kill: c => {
        if (count(c, "souls", 10) !== 10) return;
        // 英雄读出的基础攻击包含主属性，写入的是武器伤害。十杀只能给武器上下限各加一点。
        const primary = Math.floor(c.h.GetPrimaryStatValue());
        const min = c.h.GetBaseDamageMin() - primary, max = c.h.GetBaseDamageMax() - primary;
        c.h.SetBaseDamageMin(min + 1); c.h.SetBaseDamageMax(max + 1);
      } },
    { mode: "passive", radius: 450, icon: "luna_lunar_blessing",
      desc: "周围 450 内敌人护甲降低 6 点，受击时有 25% 几率反击，造成攻击与法力上限之和的魔伤。",
      tick: c => { for (const u of c.enemies(c.o, 450)) c.buff(u, 0.45, { armor: -6 }); },
      hurt: c => { if (c.chance(25)) c.hit(c.t, c.ad + c.sp); } },
    { mode: "self", cd: 60, mana: 220, radius: 650, icon: "death_prophet_exorcism",
      desc: "三道剑灵环绕 20 秒，每秒各寻找一名敌人斩击，造成 40% 攻击加 15% 法力上限的物伤。伤害的 20% 转为生命。",
      cast: c => {
        c.repeat(20, 1, () => {
          for (const u of c.enemies(c.pos(c.h), 650).slice(0, 3)) {
            c.fx(c.pos(u), 95, "light"); c.heal(c.h, 0.2 * c.hit(u, 0.4 * c.ad + 0.15 * c.sp, "physical"));
          }
        });
      } },
  ],

  // 14 火猴
  O009: [
    { mode: "point", cd: 13, mana: 17, range: 720, icon: "dragon_knight_breathe_fire",
      desc: "向前方 60°、720 距离的扇形区域喷出烈火，造成 300% 攻击的魔伤并持续燃烧 3 秒。",
      cast: c => {
        for (let i = 1; i <= 4; i++) c.fx(c.toward(c.o, c.p, 160 * i), 75 * i, "fire");
        for (const u of c.enemies(c.o, 720)) {
          if (!inside(c.o, c.p, c.pos(u), 0.866)) continue;
          c.hit(u, c.ad * 3); c.repeat(3, 1, () => c.hit(u, c.ad * 0.25));
        }
      } },
    { mode: "self", cd: 18, mana: 25, icon: "monkey_king_tree_dance",
      desc: "踏上筋斗云，获得 80 攻速与 30% 移速，持续 13 秒。",
      cast: c => { c.buff(c.h, 13, { speed: 80, move: 30 }); c.fx(c.o, 180, "storm"); } },
    { mode: "passive", icon: "monkey_king_jingu_mastery",
      desc: "每次普攻有 20% 几率造成 3.5 倍物理伤害。转职后另有 40% 几率打出必中 3 倍重击，眩晕 0.1 秒。",
      attackStart: c => beginBash(c, 40),
      hit: c => {
        if (c.chance(20)) { c.fx(c.p, 110, "fire"); c.hit(c.t, c.ad * 2.5, "physical"); }
        landBash(c, 0.1);
      } },
    { mode: "passive", icon: "monkey_king_wukongs_command", stats: { attack: 50 },
      desc: "额外增加 50 点攻击并每秒恢复生命上限的 2%。",
      tick: c => {
        if (!every(c, "immortal", 1)) return;
        c.heal(c.h, c.h.GetMaxHealth() * 0.02); c.mark("combo");
      } },
  ],

  // 15 游侠
  N00Z: [
    { mode: "self", cd: 16, mana: 15, icon: "bloodseeker_bloodrage",
      desc: "6 秒内提高 60 点攻击，普攻伤害的 50% 转为自身生命。",
      cast: c => { c.s.drain = c.now + 6; c.buff(c.h, 6, { attack: 60 }); c.fx(c.o, 170, "blood"); },
      hit: c => { if (active(c, "drain")) c.heal(c.h, c.amount * 0.5); } },
    { mode: "passive", icon: "phantom_lancer_juxtapose",
      desc: "攻击有 25% 几率唤出敌人背后的幻影，延迟 0.25 秒追加一次等额物伤。",
      hit: c => {
        if (!c.chance(25) || !c.alive(c.t)) return;
        c.fx(behind(c), 120, "dark"); c.later(0.25, () => c.hit(c.t, c.ad, "physical"));
      } },
    { mode: "passive", icon: "clinkz_strafe",
      desc: "普攻有 20% 几率附加敏捷加 2 倍力量的物伤，转职后翻倍。",
      hit: c => {
        if (!c.chance(20)) return;
        c.fx(c.p, 95, "light");
        c.hit(c.t, (c.h.GetAgility() + 2 * c.h.GetStrength()) * (c.job ? 2 : 1), "physical");
        if (c.job) c.mark("job");
      } },
    { mode: "passive", icon: "medusa_split_shot",
      desc: "每次命中有 15% 几率发射三支追踪箭，优先射击不同敌人。每支造成 2 倍敏捷加 3.5 倍力量的魔伤，转职后翻倍。",
      hit: c => {
        if (!c.chance(15)) return;
        const targets = c.enemies(c.p, 500);
        if (targets.length === 0) return;
        c.repeat(3, 0.14, i => {
          const u = targets[(i - 1) % targets.length];
          if (!c.alive(u)) return;
          c.fx(c.pos(u), 100, "storm");
          c.hit(u, (2 * c.h.GetAgility() + 3.5 * c.h.GetStrength()) * (c.job ? 2 : 1));
          if (c.job) c.mark("job");
        });
      } },
  ],

  // 16 天机老人
  E009: [
    { mode: "enemy", range: 750, radius: 285, mana: 20, cd: 10, rebirthCd: 8, jobCd: 4, icon: "zuus_lightning_bolt",
      desc: "召唤 2 到 4 次追踪雷击，每次对目标周围 285 造成 50% 魔法上限的伤害，最后对主目标造成魔法上限 2 倍的伤害并眩晕 2 秒。转职后冷却降至 4 秒。",
      cast: c => {
        const n = RandomInt(2, 4);
        c.repeat(n, 0.3, i => {
          if (!c.alive(c.t)) return;
          const p = c.pos(c.t);
          const power = c.h.GetMaxMana() * (c.rebirth > 0 ? 1.15 : 1);
          c.fx(p, 285, "storm"); c.aoe(p, 285, power * 0.5);
          if (i === n) { c.buff(c.t, 2, { stun: true }); c.hit(c.t, power * 2); }
        });
      } },
    { mode: "point", range: 600, mana: 50, cd: 12, rebirthCd: 9.6, jobCd: 2, icon: "kunkka_torrent",
      desc: "向目标方向推出四道浪潮，每道造成 70% 魔法上限的魔伤，击退 90 并减速 30% 持续 2 秒。移动会中断，转职后无需持续施法，冷却降至 2 秒。",
      cast: c => {
        let stop = false;
        c.repeat(4, 0.45, () => {
          if (!c.job && (stop || c.h.IsStunned() || c.dist(c.pos(c.h), c.o) > 40)) { stop = true; return; }
          const p = c.toward(c.o, c.p, 800);
          c.fx(c.toward(c.o, p, 400), 260, "ice");
          for (const u of c.line(c.o, p, 200)) {
            c.move(u, c.toward(c.pos(u), c.o, -90)); c.buff(u, 2, { move: -30 });
            c.hit(u, c.h.GetMaxMana() * 0.7 * (c.rebirth > 0 ? 1.15 : 1));
          }
        });
      } },
    { mode: "self", mana: 110, cd: 120, rebirthCd: 96, radius: 420, icon: "obsidian_destroyer_astral_imprisonment",
      desc: "恢复全部生命法力，无敌冥想 5 秒，每秒伤害并减速附近敌人。另有独立的致命保护，每 60 秒自动冥想 3 秒，逐秒回复 20% 生命法力。",
      cast: c => {
        c.heal(c.h, c.h.GetMaxHealth()); c.h.GiveMana(c.h.GetMaxMana());
        c.buff(c.h, 5, { root: true, disarm: true, invulnerable: true });
        c.repeat(5, 1, () => {
          c.fx(c.o, 420, "light");
            for (const u of c.enemies(c.o, 420)) {
              c.buff(u, 1.2, { move: -30 }); c.hit(u, c.h.GetMaxMana() * 0.5 * (c.rebirth > 0 ? 1.15 : 1));
            }
        });
      },
      block: c => {
        if (active(c, "coffin") || c.amount < c.h.GetHealth()) return 0;
        c.s.coffin = c.now + 60; c.buff(c.h, 3, { root: true, disarm: true, invulnerable: true });
        c.mark("combo"); c.fx(c.o, 300, "light");
        c.repeat(3, 1, () => { c.heal(c.h, c.h.GetMaxHealth() * 0.2); c.h.GiveMana(c.h.GetMaxMana() * 0.2); });
        return c.amount;
      } },
    { mode: "point", range: 1200, radius: 315, mana: 300, cd: 60, rebirthCd: 50, icon: "puck_ethereal_jaunt",
      desc: "瞬移到目标点，5 秒后返回。起点和落点各造成魔法上限 3 倍伤害，同一敌人最多承受 4.5 倍。一转后全技能伤害提高 15%，冷却降至 8/9.6/96/50 秒，每次施法有 5% 几率刷新四招。",
      afterCast: (c, slot) => {
        if (c.rebirth < 1) return;
        c.mark("rebirth");
        if (c.job && slot < 2) c.mark("job");
        if (c.chance(5)) {
          for (let i = 0; i < 4; i++) c.ready(i);
          c.fx(c.pos(c.h), 175, "light");
        }
      },
      cast: c => {
        const first = c.enemies(c.o, 315), power = c.h.GetMaxMana() * (c.rebirth > 0 ? 1.15 : 1);
        c.fx(c.o, 315, "dark"); c.aoe(c.o, 315, power * 3); c.move(c.h, c.p);
        const p = c.pos(c.h); c.fx(p, 315, "dark");
        for (const u of c.enemies(p, 315)) c.hit(u, power * (first.includes(u) ? 1.5 : 3));
        c.later(5, () => { c.move(c.h, c.o); c.fx(c.o, 180, "light"); });
      } },
  ],

  // 17 黑暗龙皇
  U007: [
    { mode: "point", cd: 14, mana: 20, range: 750, icon: "dragon_knight_fireball",
      desc: "向前方喷出 750 距离的黑炎，造成 3 倍攻击的魔伤并缴械 3 秒。",
      cast: c => {
        c.fx(c.toward(c.o, c.p, 400), 260, "dark");
        for (const u of c.line(c.o, c.toward(c.o, c.p, 750), 190)) { c.buff(u, 3, { disarm: true }); c.hit(u, c.ad * 3); }
      } },
    { mode: "passive", icon: "dragon_knight_dragon_blood",
      desc: "龙威以力量加双倍敏捷为基准，每 3 秒波动一次，最低减少基准的 30%，最高增加 100%，转职后上限升至 300%。龙怒时取最大值。",
      tick: c => {
        const scale = c.h.GetStrength() + c.h.GetAgility() * 2;
        const maximum = Math.floor(scale * (c.job ? 3 : 1));
        if (every(c, "power", 3) || c.s.dragonPower === undefined) {
          c.s.dragonPower = RandomInt(-Math.floor(scale * 0.3), maximum);
        }
        c.buff(c.h, 0.45, { attack: active(c, "wrath") ? maximum : c.s.dragonPower });
        if (c.job && active(c, "wrath")) c.mark("job");
      } },
    { mode: "passive", icon: "lycan_howl",
      desc: "普攻有 10% 几率震慑敌人 2 秒，令其无法移动、攻击和施法，承受来自自身的伤害提高 50%，转职后提高至 150%。",
      hit: c => {
        if (!c.chance(active(c, "wrath") ? 20 : 10)) return;
        c.s["howl" + c.t.entindex()] = c.now + 2;
        c.buff(c.t, 2, { root: true, disarm: true, silence: true });
        c.fx(c.p, 140, "dark");
      },
      damage: c => {
        if (!active(c, "howl" + c.t.entindex())) return;
        c.hit(c.t, c.amount * (c.job ? 1.5 : 0.5), "pure");
        if (c.job) c.mark("job");
      } },
    { mode: "self", cd: 55, mana: 60, icon: "dragon_knight_elder_dragon_form",
      desc: "20 秒内固定最高龙威，龙吟几率翻倍。普攻对目标附近 300 内其他敌人造成 100% 攻击的物伤。",
      cast: c => { c.s.wrath = c.now + 20; c.fx(c.o, 280, "fire"); },
      hit: c => { if (active(c, "wrath")) for (const u of c.enemies(c.p, 300)) if (u !== c.t) c.hit(u, c.ad, "physical"); } },
  ],

  // 18 暗影猎手
  O00A: [
    { mode: "point", range: 720, radius: 335, mana: 20, cd: 11, icon: "shadow_shaman_ether_shock",
      desc: "召唤四次天雷，每次对 335 内敌人造成 90% 法力上限的魔伤，减速 30% 持续 1.5 秒。",
      cast: c => c.repeat(4, 0.45, () => {
        c.fx(c.p, 335, "storm");
        for (const u of c.enemies(c.p, 335)) { c.buff(u, 1.5, { move: -30 }); c.hit(u, c.sp * 0.9); }
      }) },
    { mode: "point", range: 600, mana: 30, cd: 7, icon: "shadow_shaman_mass_serpent_ward",
      desc: "召唤两条毒蛇守卫，持续 20 秒。每条拥有魔法上限 40% 加 15 点的攻击，转职后守卫每次攻击有 15% 几率追加攻击力 100% 的毒伤害。",
      cast: c => {
        const n = 3 + Math.floor(c.h.GetStrength() / 400);
        for (let i = 0; i < n; i++) {
          const u = c.summon(c.toward(c.p, c.o, 105, i * 360 / n), 20, c.h.GetMaxMana() * 0.4 + 15, 300 + 10 * c.h.GetStrength(), "snake");
          c.buff(u, 20, { root: true, speed: c.h.GetAgility() * 0.2 });
        }
      },
      summonHit: (c, pet) => {
        if (!c.job || pet.GetUnitName() !== "npc_wtd_snake" || !c.chance(15)) return;
        c.fx(c.p, 110, "dark"); c.hit(c.t, pet.GetAverageTrueAttackDamage(c.t)); c.mark("job");
      } },
    { mode: "enemy", range: 650, mana: 100, cd: 17, icon: "shadow_shaman_voodoo",
      desc: "施加妖术，3 秒内令敌人沉默、缴械、减速 80% 且承受额外 30% 伤害，附近守卫集火该目标。",
      cast: c => {
        c.buff(c.t, 3, { silence: true, disarm: true, move: -80, incoming: 30 });
        for (const u of companions(c)) u.MoveToTargetToAttack(c.t);
        c.fx(c.p, 130, "dark");
      } },
    { mode: "passive", icon: "shadow_shaman_serpentine",
      desc: "额外召唤一条毒蛇，每 400 力量再多一条。每次自己普攻时，附近每条守卫有 20% 几率发动一次毒击。",
      hit: c => { for (const u of companions(c)) if (c.dist(c.pos(u), c.p) <= 650 && c.chance(20)) c.hit(c.t, c.sp * 0.8); } },
  ],

  // 19 农民
  H00U: [
    { mode: "self", cd: 18, mana: 20, radius: 420, icon: "centaur_great_fortitude",
      desc: "震击附近敌人造成双倍攻击的物伤，获得 350 生命上限与每秒 12 生命回复，持续 10 秒。", cast: c => transition(c, 0) },
    { mode: "self", cd: 17, mana: 40, radius: 420, icon: "windrunner_windrun",
      desc: "横扫附近敌人造成 2.5 倍攻击的物伤，获得 85 攻速与 20% 移速，持续 10 秒。", cast: c => transition(c, 1) },
    { mode: "self", cd: 16, mana: 80, radius: 420, icon: "crystal_maiden_brilliance_aura",
      desc: "轰击附近敌人造成 3 倍法力上限的魔伤，获得 35% 法术增幅与每秒 16 法力回复，持续 10 秒。", cast: c => transition(c, 2) },
    { mode: "self", cd: 40, mana: 160, radius: 420, icon: "tiny_grow",
      desc: "同时获得三种神圣强化 15 秒，对附近敌人造成攻击与法力上限之和 3.5 倍的魔伤。", cast: c => transition(c, 3) },
  ],

  // 20 剑魔
  N010: [
    { mode: "passive", radius: 420, icon: "bloodseeker_thirst",
      desc: "每次击杀或每五次普攻积一层鲜血，每两层获 10 攻速。积满 20 层时清空，爆发 4 倍力量的范围物伤并回复自身 20% 生命上限。",
      kill: c => gainBlood(c),
      hit: c => { if (count(c, "cut", 5) === 5) gainBlood(c); },
      tick: c => { if (c.s.blood !== undefined) c.buff(c.h, 0.4, { speed: Math.floor(c.s.blood / 2) * 10 }); } },
    { mode: "self", cd: 23, mana: 0, icon: "centaur_double_edge",
      desc: "每次普攻回复自身生命上限的 0.5%。开启后持续 10 秒，改为损失 2% 生命上限并额外造成目标生命上限 2% 的纯粹伤害。自身每损失 30% 生命，效果提高一档。",
      cast: c => { c.s.double = c.now + 10; c.fx(c.o, 160, "blood"); },
      hit: c => {
        const tier = bloodTier(c);
        if (!active(c, "double")) {
          c.heal(c.h, c.h.GetMaxHealth() * (tier + 1) * 0.005);
          c.mark("combo", 2); return;
        }
        pay(c, c.h.GetMaxHealth() * 0.02); c.hit(c.t, (0.02 + 0.01 * tier) * c.t.GetMaxHealth(), "pure");
      } },
    { mode: "self", cd: 25, mana: 0, radius: 300, icon: "bloodseeker_blood_bath",
      desc: "消耗一半当前生命，5 秒内每秒对周围敌人造成自身损失生命一半的伤害，每命中一名敌人积一层鲜血。转职后起手无敌 0.5 秒，风暴附带双刃剑的伤害和汲血效果。",
      cast: c => {
        pay(c, c.h.GetHealth() * 0.5);
        if (c.job) { c.buff(c.h, 0.5, { invulnerable: true }); c.mark("job"); }
        c.repeat(5, 1, () => {
          const p = c.pos(c.h), power = (c.h.GetMaxHealth() - c.h.GetHealth()) * 0.5;
          c.fx(p, 300, "blood");
          for (const u of c.enemies(p, 300)) {
            const tier = bloodTier(c);
            c.hit(u, power + (c.job ? u.GetMaxHealth() * (0.02 + 0.01 * tier) : 0));
            if (c.job) c.heal(c.h, c.h.GetMaxHealth() * (tier + 1) * 0.005);
            gainBlood(c);
          }
        });
      } },
    { mode: "self", cd: 60, jobCd: 20, mana: 0, icon: "huskar_berserkers_blood",
      desc: "10 秒内提升 1000 护甲、三属性各 200，每转再加 100，魔法免疫。第 5 秒生命降为 1，期间死亡永久损失 10 基础力量。转职后冷却 20 秒，护甲提升至 2000，另加 5 万生命上限且死亡不扣力量。",
      cast: c => {
        c.s.lastStand = c.now + 10;
        c.buff(c.h, 10, { ...all(200 + 100 * c.rebirth), armor: c.job ? 2000 : 1000, health: c.job ? 50000 : 0, immune: true });
        if (c.job) { c.mark("job"); }
        if (c.rebirth > 0) c.mark("rebirth");
        c.fx(c.o, 220, "blood");
        c.later(5, () => { c.h.SetHealth(1); c.fx(c.pos(c.h), 220, "blood"); });
      },
      death: c => {
        if (!c.job && active(c, "lastStand") && c.h.GetBaseStrength() >= 11) c.h.ModifyStrength(-10);
      } },
  ],

  // 21 嗜血狂魔
  U00J: [
    { mode: "passive", icon: "life_stealer_consume",
      desc: "每次击杀吞食一名敌人，每层增加 10 力量。初始上限 5 层，每转再加 5 层，死亡清空。",
      kill: c => {
        c.s.meat = Math.min(5 + 5 * c.rebirth, (c.s.meat ?? 0) + 1);
        c.buff(c.h, -1, { str: 10 * c.s.meat }, "meat");
        c.fx(c.o, 110, "blood");
        if (c.rebirth > 0) c.mark("rebirth");
      }, death: c => { c.s.meat = 0; } },
    { mode: "passive", icon: "life_stealer_ghoul_frenzy",
      desc: "每次命中叠加 10 攻速与 8% 力量，最多 5 层，最后一次命中后持续 5 秒。",
      hit: c => {
        const fresh = !active(c, "rabid");
        const base = c.h.GetStrength() - (fresh ? 0 : c.s.frenzyStr);
        c.s.frenzy = fresh ? 1 : Math.min(5, c.s.frenzy + 1);
        c.s.frenzyStr = Math.floor(base * 0.08 * c.s.frenzy);
        c.s.rabid = c.now + 5; c.buff(c.h, 5, { speed: 10 * c.s.frenzy, str: c.s.frenzyStr });
        c.mark("combo");
      } },
    { mode: "self", cd: 20, mana: 40, icon: "life_stealer_infest",
      desc: "10 秒内普攻附带自身最大生命值 10% 的范围伤害，感染目标周围 265 内敌人。",
      cast: c => { c.s.infect = c.now + 10; c.fx(c.o, 145, "dark"); },
      hit: c => { if (active(c, "infect")) { c.aoe(c.p, 265, c.h.GetMaxHealth() * 0.1); c.fx(c.p, 265, "dark"); } } },
    { mode: "self", cd: 50, mana: 100, icon: "life_stealer_feast",
      desc: "15 秒内提升 5000 生命上限，前五转每转再加 3000。普攻追加目标当前生命 4% 的伤害并回复一半，转职后开启期间汲取翻倍。转职后普攻另有 20% 几率打出必中 3 倍重击，眩晕 1 秒。",
      cast: c => {
        const bonus = 5000 + 3000 * Math.min(c.rebirth, 5);
        c.s.feast = c.now + 15;
        c.buff(c.h, 15, { health: bonus }); c.heal(c.h, bonus); c.fx(c.o, 210, "blood");
        if (c.rebirth > 0) c.mark("rebirth", 2);
      },
      attackStart: c => beginBash(c, 20),
      hit: c => {
        const double = c.job && active(c, "feast");
        const damage = c.t.GetHealth() * (double ? 0.08 : 0.04);
        c.heal(c.h, damage * 0.5);
        c.hit(c.t, damage, "physical");
        c.mark("combo", 2);
        if (double) c.mark("job");
        landBash(c, 1);
      } },
  ],

  // 22 女妖
  U00I: [
    { mode: "passive", icon: "invoker_chaos_meteor",
      desc: "普攻自动消耗 5 加法力上限的 3% 降下流星，造成法力上限 15% 加生命上限 3% 的范围魔伤。转职后改为回复等量法力并造成纯粹伤害。",
      hit: c => {
        const mana = 5 + c.h.GetMaxMana() * 0.03;
        if (c.job) { c.h.GiveMana(mana); c.mark("job"); }
        else if (!spend(c, mana)) return;
        const damage = c.h.GetMaxMana() * 0.15 + c.h.GetMaxHealth() * 0.03;
        c.later(0.25, () => { c.fx(c.p, 160, "fire"); c.aoe(c.p, 160, damage, c.job ? "pure" : "magic"); });
      } },
    { mode: "passive", radius: 350, icon: "sandking_caustic_finale",
      desc: "击杀敌人时引爆尸体，对周围 350 内敌人造成死亡单位生命上限 30% 的魔伤，最高 4 倍法力上限。自身阵亡时也会爆炸。",
      kill: c => {
        const power = Math.min(c.sp * 4, c.t.GetMaxHealth() * 0.3);
        c.later(0.1, () => { c.fx(c.p, 350, "dark"); c.aoe(c.p, 350, power); });
      },
      death: c => { c.fx(c.o, 350, "dark"); c.aoe(c.o, 350, c.h.GetMaxHealth() * 0.3); } },
    { mode: "passive", radius: 500, icon: "medusa_mana_shield",
      desc: "受击时消耗法力，为周围英雄各恢复实受伤害 70% 的生命，每 5 点治疗需要 1 点法力。",
      hurt: c => {
        const value = c.amount * 0.7;
        if (value <= 0 || !spend(c, value / 5)) return;
        c.fx(c.o, 500, "heal"); for (const u of c.allies(c.o, 500)) c.heal(u, value);
      } },
    { mode: "passive", icon: "silencer_glaives_of_wisdom", desc: "永久增加 300 智力，前五转每次再增加 140，最高 1000。",
      stats: { int: 300 },
      growth: c => {
        c.buff(c.h, -1, { int: 300 + 140 * Math.min(5, c.rebirth) }, "passive");
        if (c.rebirth > 0) { c.fx(c.o, 130, "dark"); c.mark("rebirth"); }
      } },
  ],

  // 23 精灵弩手
  E00A: [
    { mode: "self", cd: 20, mana: 0, icon: "hoodwink_sharpshooter",
      desc: "9 秒内蓄力射击。命中后每箭增加敏捷等值的攻击和 10 个百分点的血弩几率，代价是降低 50 攻速。初始可蓄两箭，每 250 敏捷多一箭，最多九箭。",
      cast: c => { c.s.draw = c.now + 9; c.s.bolts = 0; c.fx(c.o, 200, "storm"); },
      hit: c => {
        if (!active(c, "draw") || c.s.bolts >= Math.min(9, 2 + Math.floor(c.h.GetAgility() / 250))) return;
        c.s.bolts++;
        c.buff(c.h, c.s.draw - c.now, { attack: c.s.bolts * c.h.GetAgility(), speed: -50 * c.s.bolts });
        c.mark("combo");
      } },
    { mode: "self", cd: 1, mana: 0, icon: "hoodwink_scurry",
      desc: "受击有 20% 几率侧移 240，获得 30% 闪避与 40 攻速 2 秒后返回原位。点击开关位移。",
      cast: c => { c.s.stationary = 1 - (c.s.stationary ?? 0); c.fx(c.o, 140, "storm"); },
      hurt: c => {
        if (active(c, "evading") || !c.chance(20)) return;
        c.s.evading = c.now + 2; c.buff(c.h, 2, { evasion: 30, speed: 40 });
        if (c.s.stationary === 1) return;
        c.move(c.h, c.toward(c.o, c.p, 240, 90)); c.later(2, () => c.move(c.h, c.o));
      } },
    { mode: "passive", radius: 375, icon: "luna_moon_glaive",
      desc: "普攻有 15% 几率溅射 375 内敌人，额外造成 2 倍攻击的物伤。",
      hit: c => { if (c.chance(15)) { c.fx(c.p, 375, "light"); c.aoe(c.p, 375, 2 * c.ad, "physical"); } } },
    { mode: "passive", icon: "windrunner_powershot",
      desc: "普攻有 15% 几率射出血弩，造成 3 倍敏捷伤害，回复一半。蓄力九箭逐击提高触发几率。转职后伤害提高至 9 倍敏捷。",
      hit: c => {
        if (!c.chance(15 + (active(c, "draw") ? 10 * c.s.bolts : 0))) return;
        const damage = c.h.GetAgility() * (c.job ? 9 : 3);
        c.fx(c.p, 160, "blood"); c.hit(c.t, damage); c.heal(c.h, damage * 0.5);
        if (c.job) c.mark("job");
      } },
  ],

  // 24 召唤师
  N014: [
    { mode: "point", range: 800, cd: 30, mana: 40, icon: "lycan_summon_wolves",
      desc: "召唤一只地狱犬，拥有自身双倍生命和 80% 魔法上限的攻击，持续 60 秒。转职后攻击有 15% 几率追加 70% 攻击的纯粹伤害。", cast: c => beast(c, "wolf", c.p) },
    { mode: "self", cd: 40, mana: 80, icon: "jakiro_dual_breath",
      desc: "召唤双头魔龙，拥有自身 150% 生命与 120% 魔法上限的攻击，持续 70 秒。转职后攻击有 15% 几率追加攻击力 100% 的魔伤。", cast: c => beast(c, "dragon", c.o) },
    { mode: "passive", icon: "beastmaster_inner_beast",
      desc: "主人普攻时将实际伤害的 50% 转为附近幻兽生命，指挥幻兽集火。幻兽普攻为主人恢复实际伤害的 30%。",
      summonHit: (c, pet) => {
        const wolf = pet.GetUnitName() === "npc_wtd_wolf";
        if (!wolf && pet.GetUnitName() !== "npc_wtd_dragon") return;
        c.heal(c.h, c.amount * 0.3);
        if (!c.job || !c.chance(15)) return;
        c.fx(c.p, 120, wolf ? "blood" : "fire");
        c.hit(c.t, pet.GetAverageTrueAttackDamage(c.t) * (wolf ? 0.7 : 1), wolf ? "pure" : "magic");
        c.mark("job");
      },
      hit: c => {
        for (const u of companions(c)) {
          c.heal(u, c.amount * 0.5);
          if (!c.alive(c.t) || c.dist(c.pos(u), c.p) > 650) continue;
          u.MoveToTargetToAttack(c.t);
        }
      } },
    { mode: "passive", icon: "lycan_summon_spirit_wolves",
      desc: "每秒额外恢复 3 法力。每次召唤地狱犬或魔龙有 50% 几率额外召唤一只同攻击力的影兽，持续 24 秒，转职后几率升至 65%。",
      stats: { manaRegen: 3 } },
  ],

  // 25 醉弓
  E00C: [
    { mode: "passive", icon: "templar_assassin_psi_blades",
      desc: "普攻穿透后方 780 距离内的三个敌人，每穿透一个目标物伤增加 20%。",
      hit: c => {
        let n = 0;
        for (const u of c.line(c.p, c.toward(c.p, c.o, -780), 105)) {
          if (u === c.t) continue;
          n++; c.hit(u, c.ad * (1 + 0.2 * n), "physical");
          if (n === 3) break;
        }
      } },
    { mode: "self", cd: 1, mana: 0, icon: "brewmaster_drunken_brawler",
      desc: "有 20% 几率闪避一次伤害、后撤 175 并反击，获得一层醉意，最多九层。点击开关后撤。",
      cast: c => { c.s.steady = 1 - (c.s.steady ?? 0); c.fx(c.o, 160, "light"); },
      block: c => {
        if (!c.chance(20) || c.t === c.h || !c.alive(c.t)) return 0;
        c.s.drunk = Math.min(9, (c.s.drunk ?? 0) + 1);
        c.later(0.04, () => {
          if (c.s.steady !== 1) c.move(c.h, c.toward(c.o, c.p, -175));
          c.hit(c.t, c.ad, "physical");
        });
        return c.amount;
      } },
    { mode: "passive", icon: "brewmaster_drunken_brawler_crit",
      desc: "普攻初始有 10% 几率造成 3 倍物伤。每层醉意提高 5 个百分点暴击几率与 4% 吸血。转职后普攻另有 10% 几率射出断情箭，造成 3 倍敏捷伤害并令目标攻击有 50% 几率落空，持续 1 秒。",
      hit: c => {
        const stacks = c.s.drunk ?? 0;
        const crit = c.chance(10 + 5 * stacks) ? c.hit(c.t, 2 * c.ad, "physical") : 0;
        c.heal(c.h, (c.amount + crit) * stacks * 0.04);
        if (c.job && c.chance(10)) {
          c.buff(c.t, 1, { miss: 50 }, "heartbreak");
          c.fx(c.p, 165, "dark"); c.hit(c.t, 3 * c.h.GetAgility()); c.mark("job");
        }
      } },
    { mode: "passive", icon: "brewmaster_cinder_brew",
      desc: "每层醉意提升 8 点攻击。连续命中同一敌人每次降低 2 点护甲，持续 8 秒，最多九层。",
      hit: c => {
        c.s.chips = active(c, "chipped") && c.s.chipId === c.t.entindex() ? Math.min(9, c.s.chips + 1) : 1;
        c.s.chipId = c.t.entindex(); c.s.chipped = c.now + 8; c.buff(c.t, 8, { armor: -2 * c.s.chips });
      },
      tick: c => { if ((c.s.drunk ?? 0) > 0) c.buff(c.h, 0.4, { attack: c.s.drunk * 8 }); } },
  ],

  // 26 冰之法师
  H00X: [
    { mode: "point", range: 750, radius: 320, cd: 11, mana: 25, icon: "lich_frost_nova",
      desc: "冰陨石在 0.45 秒后落地，造成魔法上限 2 倍的魔伤并冻结敌人 2 秒。",
      cast: c => c.later(0.45, () => {
        c.fx(c.p, 320, "ice");
        for (const u of c.enemies(c.p, 320)) {
          c.hit(u, c.h.GetMaxMana() * 2);
          c.s["ice" + u.entindex()] = clock() + 2; c.buff(u, 2, { stun: true });
        }
      }) },
    { mode: "passive", radius: 450, icon: "crystal_maiden_freezing_field",
      desc: "每 6 秒冻结周围 450 内敌人 1 秒，造成魔法上限 2 倍的魔伤。每 500 敏捷减少 1 秒间隔，最低 2 秒。冰之双子也会释放冰霜。",
      tick: c => {
        if (!every(c, "frost", Math.max(2, 6 - Math.floor(c.h.GetAgility() / 500)))) return;
        const centers = [c.o];
        for (const key of ["twin", "previousTwin"]) {
          if (!active(c, key)) continue;
          const twin = EntIndexToHScript(c.s[key + "Id"] as EntityIndex) as U;
          if (c.alive(twin) && twin.GetTeamNumber() === c.h.GetTeamNumber() && (twin.IsIllusion() || twin.GetOwner() === c.h))
            centers.push(c.pos(twin));
        }
        for (const p of centers) {
          c.fx(p, 450, "ice");
          for (const u of c.enemies(p, 450)) {
            const key = "ice" + u.entindex();
            c.hit(u, c.h.GetMaxMana() * 2);
            c.s[key] = Math.max(c.s[key] ?? -1000, c.now + 1); c.buff(u, 1, { stun: true });
          }
        }
      } },
    { mode: "passive", icon: "ancient_apparition_ice_vortex",
      desc: "对被自己冻结的敌人造成额外 100% 伤害。转职后额外伤害提高至 300%。",
      damage: c => {
        if ((c.s["ice" + c.t.entindex()] ?? -1000) <= c.now) return;
        c.hit(c.t, c.amount * (c.job ? 3 : 1), "pure");
        if (c.job) c.mark("job");
      } },
    { mode: "self", cd: 26, jobCd: 10, mana: 260, icon: "naga_siren_mirror_image",
      desc: "召唤拥有自身 200% 攻击的冰之双子 18 秒，与本体同步释放冰霜。转职后冷却降至 10 秒，双子攻击提升至 400%，承伤减半。",
      cast: c => {
        const twin = c.clone(c.o, 18, c.job ? 400 : 200, c.job ? 50 : 100);
        if (c.job) { c.mark("job"); }
        if (active(c, "twin")) {
          c.s.previousTwinId = c.s.twinId; c.s.previousTwin = c.s.twin;
        }
        c.s.twinId = twin.entindex(); c.s.twin = c.now + 18; c.fx(c.o, 220, "ice");
      } },
  ],

  // 27 骑士
  H00Y: [
    { mode: "enemy", range: 700, radius: 280, cd: 15, mana: 10, icon: "chaos_knight_reality_rift",
      desc: "冲锋至敌人面前，对其周围 280 内敌人造成 3.5 倍攻击的物伤，眩晕主目标 2 秒。",
      cast: c => {
        c.move(c.h, c.toward(c.p, c.o, 100)); c.fx(c.p, 280, "earth"); c.buff(c.t, 2, { stun: true });
        c.aoe(c.p, 280, c.ad * 3.5, "physical");
      } },
    { mode: "passive", icon: "centaur_return",
      desc: "每损失 20% 生命，额外每秒回复 1% 生命上限。每次受击有 20% 几率回复 3% 生命上限。",
      tick: c => {
        if (!every(c, "knight", 1)) return;
        const tier = Math.floor((100 - c.h.GetHealthPercent()) / 20);
        if (tier > 0) { c.heal(c.h, c.h.GetMaxHealth() * 0.01 * tier); c.mark("combo"); }
      },
      hurt: c => {
        if (c.chance(20)) { c.heal(c.h, c.h.GetMaxHealth() * 0.03); c.mark("combo"); }
      } },
    { mode: "passive", icon: "sven_warcry",
      desc: "累计承受生命上限 15% 的伤害，下一次普攻打出四倍重击及等量分裂。转职后单次承伤最多为最大生命的 15%，重击无视护甲。",
      block: c => {
        const excess = c.amount - c.h.GetMaxHealth() * 0.15;
        if (!c.job || excess <= 0) return 0;
        c.fx(c.o, 135, "light"); c.mark("job"); return excess;
      },
      hurt: c => {
        const value = (c.s.fortitude ?? 0) + c.amount, threshold = c.h.GetMaxHealth() * 0.15;
        c.s.heavy = (c.s.heavy ?? 0) + Math.floor(value / threshold); c.s.fortitude = value % threshold;
        if (value >= threshold) c.fx(c.o, 0, "fire");
      },
      hit: c => {
        if ((c.s.heavy ?? 0) < 1) return;
        c.s.heavy--; c.fx(c.p, 285, "earth");
        // 普攻本身已由引擎结算，主目标仅补足至四倍面板攻击。
        for (const u of c.enemies(c.p, 285)) {
          if (c.job) c.hit(u, 4 * c.ad - (u === c.t ? c.amount : 0), "pure");
          else c.hit(u, (u === c.t ? 3 : 4) * c.ad, "physical");
        }
        if (c.job) c.mark("job");
      } },
    { mode: "passive", icon: "weaver_geminate_attack",
      desc: "普攻有 15% 基础几率追击一次，每 25 敏捷增加 1% 几率，每 500 力量增加一次追击，最多六次。",
      hit: c => {
        if (!c.chance(15 + Math.floor(c.h.GetAgility() / 25))) return;
        c.repeat(Math.min(6, 1 + Math.floor(c.h.GetStrength() / 500)), 0.12, () => c.hit(c.t, c.ad, "physical"));
      } },
  ],

  // 28 深渊巨虫
  N015: [
    { mode: "passive", icon: "doom_bringer_devour",
      desc: "每次击杀吞噬一名敌人，三属性各加 1，每转每层额外加 1，最多 40 层。叠满后死亡清空。",
      kill: c => {
        c.s.food = Math.min(40, (c.s.food ?? 0) + 1);
        c.buff(c.h, -1, all((1 + c.rebirth) * c.s.food), "devour");
        c.fx(c.o, 115, "dark");
        if (c.rebirth > 0) c.mark("rebirth");
      },
      growth: c => {
        if ((c.s.food ?? 0) > 0) c.buff(c.h, -1, all((1 + c.rebirth) * c.s.food), "devour");
      },
      death: c => { if (c.s.food === 40) c.s.food = 0; } },
    { mode: "self", cd: 20, mana: 0, radius: 260, icon: "venomancer_venomous_gale",
      desc: "9 秒内普攻吸取目标生命上限的 2%，吞噬满层后增至 3%。对周围敌人造成 35% 全属性之和的魔伤。转职后主目标另受最大生命 1% 的伤害。",
      cast: c => { c.s.bile = c.now + 9; c.fx(c.o, 180, "dark"); },
      hit: c => {
        if (!active(c, "bile")) return;
        const stolen = c.t.GetMaxHealth() * (c.s.food === 40 ? 0.03 : 0.02);
        c.heal(c.h, stolen);
        c.hit(c.t, stolen + (c.job ? c.t.GetMaxHealth() * 0.01 : 0));
        c.fx(c.p, 260, "dark"); c.aoe(c.p, 260, 0.35 * attributes(c));
        if (c.job) c.mark("job");
      } },
    { mode: "passive", icon: "life_stealer_open_wounds",
      desc: "普攻吸血，回复实际命中伤害 30% 的生命。",
      hit: c => { c.heal(c.h, c.amount * 0.3); c.mark("combo"); } },
    { mode: "self", cd: 40, jobCd: 20, mana: 50, icon: "ursa_enrage",
      desc: "变异外壳，9 秒内提升 150 点攻速与 9999 点护甲。转职后冷却降至 20 秒。",
      cast: c => {
        c.buff(c.h, 9, { speed: 150, armor: 9999 }); c.fx(c.o, 230, "earth");
        if (c.job) { c.mark("job"); }
      } },
  ],
};
