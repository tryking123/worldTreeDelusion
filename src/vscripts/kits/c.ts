import type { Ctx, Kits, P, U } from "./types";

// 原名册 56–82。属性伤害换算为普攻或法强，战斗记录始终跟随实际英雄。
function active(c: Ctx, key: string) {
  return (c.s[key] ?? 0) > c.now;
}

function lost(h: U) {
  return h.GetMaxHealth() - h.GetHealth();
}

function sacrifice(h: U, fraction: number) {
  h.SetHealth(Math.max(1, Math.ceil(h.GetHealth() * (1 - fraction))));
}

function disable(c: Ctx, u: U, duration: number) {
  if (duration > 0 && c.alive(u)) c.buff(u, duration, { stun: true }, "stun");
}

function blast(c: Ctx, p: P, radius: number, power: number, duration: number) {
  for (const u of c.enemies(p, radius)) {
    c.hit(u, power);
    disable(c, u, duration);
  }
}

function behind(c: Ctx, u: U) {
  const v = u.GetForwardVector();
  const p = c.pos(u);
  c.move(c.h, Vector(p.x - v.x * 95, p.y - v.y * 95, p.z));
}

function radial(c: Ctx, center: P, index: number, n: number, r: number) {
  return c.toward(center, Vector(center.x + 1, center.y, center.z), r, index * 360 / n);
}

function venom(c: Ctx, u: U) {
  if (!c.alive(u)) return;
  const key = "venom" + u.entindex();
  // 同目标只延长到期时间，连续快攻不会重置第一跳。
  const ticking = c.s[key] !== undefined;
  c.s[key] = c.now + 2;
  c.buff(u, 2, { move: -25, speed: -30 }, "venom");
  if (ticking) return;
  const tick = (): void => {
    const now = GameRules.GetGameTime();
    if (c.alive(u) && c.s[key] >= now - 0.1) {
      c.hit(u, Math.min(0.03 * u.GetMaxHealth(), 0.7 * c.ad));
      if (c.s[key] > now + 0.1) { c.later(1, tick); return; }
    }
    delete c.s[key];
  };
  c.later(1, tick);
}

function recoil(c: Ctx, time: number) {
  // 格挡回调中只返回抵消值。反伤在下一帧结算，避免递归。
  c.later(0.03, () => {
    if (!c.alive(c.t) || c.t.GetTeamNumber() === c.h.GetTeamNumber()) return;
    c.hit(c.t, c.amount, "pure");
    disable(c, c.t, time);
  });
}

function storePain(this: void, c: Ctx) {
  c.s.pain = Math.min(1, (c.s.pain ?? 0) + c.amount / c.h.GetMaxHealth());
}

function consumePain(this: void, c: Ctx) {
  if ((c.s.pain ?? 0) < 0.1) return;
  c.s.pain -= 0.1;
  c.heal(c.h, c.ad);
  c.aoe(c.p, 270, c.ad, "physical");
  c.hit(c.t, 2 * c.ad, "pure");
  disable(c, c.t, 0.5);
  c.buff(c.t, 3, { armor: -6 }, "pierce");
  c.fx(c.p, 270, "blood");
}

function freezeOnCast(c: Ctx) {
  for (const u of c.enemies(c.o, 700)) disable(c, u, 1);
  c.shield(c.h, 3, 1.5 * c.sp);
}

function icePower(c: Ctx) {
  freezeOnCast(c);
  const coefficient = active(c, "grace") ? 2 : 1;
  c.s.grace = 0;
  return c.sp * coefficient;
}

function burnKey(u: U) {
  return "flame" + u.entindex();
}

function ignite(c: Ctx, u: U) {
  if (!c.alive(u)) return;
  const key = burnKey(u);
  const until = c.now + 2;
  c.s[key] = until;
  c.repeat(4, 0.5, i => {
    if (c.s[key] !== until) return;
    if (c.alive(u)) {
      c.fx(c.pos(u), 85, "fire");
      c.hit(u, 0.45 * c.sp);
    }
    if (i === 4) delete c.s[key];
  });
}

function eyeCooldown(c: Ctx, seconds: number) {
  if (!active(c, "eye")) return;
  c.a.EndCooldown();
  c.a.StartCooldown(seconds);
}

// 虎啸使用滚动窗口。当英雄死亡或长时间暂停采样，清空上一段记录。
function recordTiger(this: void, c: Ctx) {
  const s = c.s;
  if (c.now - (s.sampleTime ?? 0) > 0.7) {
    s.recorded = 0;
    s.index = 0;
    s.totalTaken = 0;
  }
  s.sampleTime = c.now;
  const index = s.index ?? 0;
  s["life" + index] = c.h.GetHealth();
  s["mana" + index] = c.h.GetMana();
  s["taken" + index] = s.totalTaken ?? 0;
  s["x" + index] = c.o.x;
  s["y" + index] = c.o.y;
  s["z" + index] = c.o.z;
  s.recorded = Math.min((s.recorded ?? 0) + 1, 13);
  s.index = (index + 1) % 13;
}

export const kits: Kits = {
  // 赤瞳
  E015: [
    {
      icon: "venomancer_poison_sting", mode: "point", cd: 11, mana: 35, range: 700, radius: 350,
      desc: "斩击指定区域，造成 4 倍攻击的物理伤害。斩击和普攻均使敌人中毒 2 秒，降低移速和攻速，每秒损失 3% 最大生命，单跳上限 0.7 倍攻击。",
      cast: c => {
        c.fx(c.p, 350, "blood");
        for (const u of c.enemies(c.p, 350)) {
          c.hit(u, 4 * c.ad, "physical");
          venom(c, u);
        }
      },
      hit: c => venom(c, c.t),
    },
    {
      icon: "phantom_assassin_phantom_strike", mode: "passive", desc: "普攻向附近敌人溅射 30% 攻击伤害。20% 几率绕至目标身后，对周围造成 2.5 倍攻击的斩击。",
      hit: c => {
        for (const u of c.enemies(c.p, 300)) if (u !== c.t) c.hit(u, c.ad * 0.3, "physical");
        if (!c.chance(20) || !c.alive(c.t)) return;
        behind(c, c.t);
        c.aoe(c.p, 300, c.ad * 2.5, "physical");
        c.fx(c.p, 300, "dark");
      },
    },
    {
      icon: "spirit_breaker_greater_bash", mode: "passive", desc: "普攻有 20% 几率震退目标 300 距离，眩晕 1 秒，并对周围造成 3 倍攻击的物理伤害。",
      hit: c => {
        if (!c.chance(20)) return;
        c.aoe(c.p, 300, 3 * c.ad, "physical");
        disable(c, c.t, 1);
        if (c.alive(c.t)) c.move(c.t, c.toward(c.p, c.o, -300));
      },
    },
    {
      icon: "bloodseeker_bloodrage", mode: "self", cd: 35, mana: 90, desc: "魔化 10 秒，魔法免疫。普攻有 50% 几率追加 5 倍攻击伤害，将普攻实伤的 10% 转为攻击速度，最高 150 点。",
      cast: c => {
        c.s.demon = c.now + 10;
        c.s.fury = 0;
        c.buff(c.h, 10, { immune: true });
        c.fx(c.o, 250, "blood");
      },
      hit: c => {
        if (!active(c, "demon")) return;
        if (c.chance(50)) c.hit(c.t, 5 * c.ad, "physical");
        c.s.fury = Math.min(150, (c.s.fury ?? 0) + c.amount / 10);
        c.buff(c.h, c.s.demon - c.now, { speed: c.s.fury }, "fury");
      },
    },
  ],

  // 宇智波·佐助
  H01K: [
    {
      icon: "zuus_lightning_bolt", mode: "enemy", cd: 7, mana: 35, range: 700, radius: 500,
      desc: "千鸟直击目标，造成 3 倍攻击伤害，并对周围敌人造成 4 倍攻击伤害，命中者眩晕 2 秒。",
      cast: c => {
        c.fx(c.p, 500, "storm");
        for (const u of c.enemies(c.p, 500)) {
          c.hit(u, (u === c.t ? 3 : 4) * c.ad);
          disable(c, u, 2);
        }
      },
    },
    {
      icon: "antimage_counterspell", mode: "self", cd: 15, mana: 45, desc: "无敌 1 秒，随后获得 5 秒魔法免疫。平时有 25% 几率格挡伤害并短暂眩晕攻击者。",
      cast: c => {
        c.buff(c.h, 1, { invulnerable: true }, "phase");
        c.later(1, () => c.buff(c.h, 5, { immune: true }, "guard"));
      },
      block: c => {
        if (!c.chance(25)) return 0;
        c.later(0.03, () => disable(c, c.t, 0.2));
        return c.amount;
      },
    },
    {
      icon: "zuus_thundergods_wrath", mode: "enemy", cd: 20, mana: 75, range: 800, radius: 1000, stats: { magicResist: 20 },
      desc: "雷兽降临，范围内造成 3 倍战力伤害，主目标眩晕 3 秒。被动增加 20% 魔抗，普攻有 15% 几率追加 4 倍攻击伤害。",
      cast: c => {
        c.fx(c.p, 1000, "storm");
        c.aoe(c.p, 1000, (c.sp + c.ad) * 1.5);
        disable(c, c.t, 3);
      },
      hit: c => { if (c.chance(15)) c.hit(c.t, 4 * c.ad); },
    },
    {
      icon: "sven_gods_strength", mode: "self", cd: 30, mana: 100, desc: "展开须佐能乎 10 秒，魔法免疫，获得 50 攻速和 30% 减伤，普攻追加 2 倍攻击伤害。常驻反弹 5% 普攻伤害。",
      cast: c => {
        c.s.susanoo = c.now + 10;
        c.buff(c.h, 10, { immune: true, speed: 50, incoming: -30 });
        c.fx(c.o, 300, "dark");
      },
      hit: c => { if (active(c, "susanoo")) c.hit(c.t, 2 * c.ad); },
      hurt: c => c.hit(c.t, 0.05 * c.amount, "pure"),
    },
  ],

  // 辰南
  O00K: [
    {
      icon: "nevermore_shadowraze2", mode: "point", cd: 12, mana: 35, range: 500, radius: 300,
      desc: "黑掌在 0.35 秒后轰击地面，造成 4 倍攻击伤害和 2 秒眩晕。",
      cast: c => {
        c.fx(c.p, 300, "dark");
        c.later(0.35, () => {
          blast(c, c.p, 300, 4 * c.ad, 2);
          c.fx(c.p, 300, "earth");
        });
      },
    },
    {
      icon: "antimage_blink", mode: "point", cd: 15, mana: 30, range: 650, stats: { evasion: 25 },
      desc: "瞬移到指定地点，增加 70 攻速和 20% 移速，持续 6 秒。常驻 25% 闪避。",
      cast: c => {
        c.move(c.h, c.p);
        c.buff(c.h, 6, { speed: 70, move: 20 });
      },
    },
    {
      icon: "dragon_knight_breathe_fire", mode: "passive", desc: "普攻有 20% 几率召出真魔，造成 3 倍攻击加自身已损失生命 35% 的范围伤害。",
      hit: c => {
        if (!c.chance(20)) return;
        c.aoe(c.p, 325, 3 * c.ad + lost(c.h) * 0.35);
        c.fx(c.p, 325, "dark");
      },
    },
    {
      icon: "chaos_knight_phantasm", mode: "self", cd: 50, mana: 0, stats: { armor: 8 },
      desc: "牺牲当前生命的 35%，召出 7 道拥有自身 30% 攻击的魔影，持续 12 秒。每道存活至最后一刻的魔影为本体增加 15 攻击，持续 8 秒。常驻 8 护甲。",
      cast: c => {
        sacrifice(c.h, 0.35);
        const shadows: U[] = [];
        for (let i = 0; i < 7; i++) shadows.push(c.summon(radial(c, c.o, i, 7, 190), 12, c.ad * 0.3, 280, "spirit"));
        c.later(11.9, () => {
          let alive = 0;
          for (const u of shadows) if (c.alive(u)) alive++;
          if (alive > 0) c.buff(c.h, 8, { attack: 15 * alive });
        });
      },
    },
  ],

  // 呆萌冰兰喵
  H01N: [
    {
      icon: "clinkz_searing_arrows", mode: "self", cd: 12, mana: 0, desc: "消耗一半当前法力，5 秒内的每次普攻均附加等于所耗法力 1.5 倍的光箭伤害。",
      cast: c => {
        const mana = c.h.GetMana() / 2;
        c.h.SpendMana(mana, c.a);
        c.s.light = c.now + 5;
        c.s.arrow = mana * 1.5;
      },
      hit: c => { if (active(c, "light")) c.hit(c.t, c.s.arrow ?? 0); },
    },
    {
      icon: "mirana_leap", mode: "point", cd: 15, mana: 30, range: 600, desc: "飞跃后 5 秒内下次攻击标记目标，使其移速与攻速大幅降低 5 秒。期间命中 4 次，引爆标记造成目标 20% 最大生命伤害，上限 6 倍法强。",
      cast: c => {
        c.move(c.h, c.p);
        c.s.leap = c.now + 5;
        c.s.mark = 0;
      },
      hit: c => {
        if (active(c, "leap")) {
          c.s.leap = 0;
          c.s.mark = c.now + 5;
          c.s.foe = c.t.entindex();
          c.s.arrows = 0;
          c.buff(c.t, 5, { move: -60, speed: -100 }, "mark");
        }
        if (!active(c, "mark") || c.s.foe !== c.t.entindex()) return;
        c.s.arrows = (c.s.arrows ?? 0) + 1;
        if (c.s.arrows === 4) {
          c.s.mark = 0;
          c.hit(c.t, Math.min(6 * c.sp, c.t.GetMaxHealth() * 0.2));
          c.fx(c.p, 180, "light");
        }
      },
    },
    {
      icon: "templar_assassin_refraction", mode: "passive", desc: "受到普攻时每秒累积 8% 格挡，离开战斗 3 秒后改为每秒累积 4% 移速，各至多 8 层。每 10 点法力增加 1 点攻击。",
      hurt: c => {
        if (!active(c, "combat")) c.s.since = c.now;
        c.s.combat = c.now + 3;
      },
      block: c => active(c, "combat") && c.chance(8 * Math.min(8, 1 + Math.floor(c.now - (c.s.since ?? c.now)))) ? c.amount : 0,
      tick: c => {
        c.s.start ??= c.now;
        const rest = Math.max(0, c.now - (c.s.combat ?? c.s.start));
        c.buff(c.h, 0.6, { attack: Math.floor(c.h.GetMana() / 10), move: 4 * Math.min(8, Math.floor(rest)) });
      },
    },
    {
      icon: "mirana_arrow", mode: "enemy", cd: 35, mana: 120, range: 1000, radius: 600, stats: { speed: 60 },
      desc: "终焉一箭眩晕目标 2 秒，周围每多一名敌人，范围伤害由 3 倍法强增加 0.75 倍，最高 9 倍。被动增加 60 攻速，20% 几率格挡并反弹。",
      cast: c => {
        const n = c.enemies(c.p, 600).length;
        c.fx(c.p, 600, "light");
        c.aoe(c.p, 600, c.sp * Math.min(9, 2.25 + 0.75 * n));
        disable(c, c.t, 2);
      },
      block: c => {
        if (!c.chance(20)) return 0;
        recoil(c, 0);
        return c.amount;
      },
    },
  ],

  // 暴力冰兰喵
  N01V: [
    {
      icon: "pangolier_swashbuckle", mode: "point", cd: 14, mana: 25, range: 1000, desc: "向前突进，沿途造成 3 倍法强伤害并眩晕 2 秒。战鬼形态额外触发落地震击。",
      cast: c => {
        for (const u of c.line(c.o, c.p, 160)) {
          c.hit(u, 3 * c.sp);
          disable(c, u, 2);
        }
        c.move(c.h, c.p);
        if (c.s.ghost === 1) {
          c.aoe(c.p, 320, c.sp * 2, "physical");
          c.fx(c.p, 320, "earth");
        }
      },
    },
    {
      icon: "spectre_dispersion", mode: "point", cd: 13, mana: 40, range: 600, desc: "瞬移后格挡所有伤害 2 秒，反击眩晕对手 2 秒。格挡成功后的 2 秒内，下一击触发苍穹破晓，降低目标 12 护甲，持续 8 秒。",
      cast: c => {
        c.move(c.h, c.p);
        c.s.guard = c.now + 2;
        c.fx(c.p, 180, "ice");
      },
      block: c => {
        if (!active(c, "guard")) return 0;
        c.s.dawn = c.now + 2;
        c.later(0.03, () => disable(c, c.t, 2));
        return c.amount;
      },
      hit: c => {
        if (!active(c, "dawn")) return;
        c.s.dawn = 0;
        c.buff(c.t, 8, { armor: -12 });
        c.hit(c.t, c.sp, "pure");
      },
    },
    {
      icon: "phantom_assassin_blur", mode: "passive", stats: { evasion: 33 }, desc: "获得 33% 闪避。红颜形态有 33% 几率格挡，战鬼形态则有 30% 几率触发战魂怒，造成双倍、四倍或八倍普攻。",
      block: c => c.s.ghost !== 1 && c.chance(33) ? c.amount : 0,
      hit: c => {
        if (c.s.ghost !== 1 || !c.chance(30)) return;
        const multiplier = c.chance(100 / 3) ? 7 : c.chance(50) ? 3 : 1;
        c.hit(c.t, c.ad * multiplier, "physical");
      },
    },
    {
      icon: "troll_warlord_berserkers_rage", mode: "self", cd: 10, mana: 10, desc: "在红颜与战鬼之间转换。进入战鬼后的第一击追加 8 倍法强伤害，持续获得 150 攻击，降低 75 攻速和 30% 移速。",
      cast: c => {
        c.s.ghost = c.s.ghost === 1 ? 0 : 1;
        c.s.firstBlow = c.s.ghost;
        c.fx(c.o, 280, c.s.ghost === 1 ? "blood" : "ice");
      },
      tick: c => {
        if (c.s.ghost === 1) c.buff(c.h, 0.55, { speed: -75, move: -30, attack: 150 });
      },
      hit: c => {
        if (c.s.firstBlow !== 1) return;
        c.s.firstBlow = 0;
        c.hit(c.t, 8 * c.sp, "physical");
      },
    },
  ],

  // 枪神
  H01T: [
    {
      icon: "void_spirit_astral_step", mode: "point", cd: 10, mana: 20, range: 1000, desc: "真龙闪身穿过敌阵，沿途造成 1.5 倍攻击加 1.5 倍法强的物理伤害。",
      cast: c => {
        for (const u of c.line(c.o, c.p, 130)) c.hit(u, 1.5 * (c.ad + c.sp), "physical");
        c.move(c.h, c.p);
        c.fx(c.p, 160, "storm");
      },
    },
    {
      icon: "pangolier_shield_crash", mode: "self", cd: 10, mana: 25, radius: 360, desc: "腾空 1.5 秒，增加 300 攻速。落地时对周围造成 2 倍攻击加 2 倍法强的伤害。",
      cast: c => {
        c.buff(c.h, 1.5, { speed: 300, flying: true });
        c.later(1.5, () => {
          c.fx(c.pos(c.h), 360, "earth");
          c.aoe(c.pos(c.h), 360, 2 * (c.ad + c.sp));
        });
      },
    },
    {
      icon: "slardar_bash", mode: "passive", stats: { speed: 100 }, desc: "增加 100 攻速，每次普攻有 15% 几率造成三倍伤害并眩晕目标 1 秒。",
      hit: c => {
        if (!c.chance(15)) return;
        c.hit(c.t, 2 * c.ad, "physical");
        disable(c, c.t, 1);
      },
    },
    {
      icon: "dragon_knight_elder_dragon_form", mode: "passive", stats: { attack: 100 }, desc: "增加 100 攻击。普攻有 10% 几率召出龙魂贯穿目标及其身后 450 距离，额外造成 6 倍攻击伤害。每 30 点法强增加 1% 几率，上限 35%。",
      hit: c => {
        if (!c.chance(Math.min(35, 10 + c.sp / 30))) return;
        const end = c.toward(c.p, c.o, -450);
        c.fx(c.p, 250, "storm");
        for (const u of c.line(c.o, end, 130)) c.hit(u, 6 * c.ad);
      },
    },
  ],

  // 禁忌人偶
  N01X: [
    {
      icon: "huskar_life_break", mode: "enemy", cd: 10, mana: 30, range: 800, desc: "将水纹打入目标体内，造成 3 倍攻击加其当前生命 15% 的伤害，生命部分上限 4 倍攻击。",
      cast: c => {
        c.fx(c.p, 150, "ice");
        c.hit(c.t, c.ad * 3 + Math.min(c.ad * 4, c.t.GetHealth() * 0.15));
      },
    },
    {
      icon: "riki_blink_strike", mode: "enemy", cd: 11, mana: 25, range: 600, desc: "以太刀影贯穿目标，在其身后出现，造成 5 倍攻击的物理伤害并眩晕 2 秒。",
      cast: c => {
        behind(c, c.t);
        c.hit(c.t, 5 * c.ad, "physical");
        disable(c, c.t, 2);
      },
    },
    {
      icon: "ursa_overpower", mode: "passive", desc: "普攻有 10% 几率追加 4 次连击，每次造成 1 倍攻击物理伤害。每 35 攻击额外增加 1% 几率，上限 30%。",
      hit: c => {
        if (!c.chance(Math.min(30, 10 + c.ad / 35))) return;
        c.repeat(4, 0.09, () => {
          if (!c.alive(c.t)) return;
          c.hit(c.t, c.ad, "physical");
          c.fx(c.pos(c.t), 90, "blood");
        });
      },
    },
    {
      icon: "axe_counter_helix", mode: "passive", desc: "受到普攻时有 22% 几率激发御雷，获得 35 护甲和 350 攻击，持续 1 秒。每 0.8 秒至多触发一次。",
      hurt: c => {
        if (active(c, "armor") || !c.chance(22)) return;
        c.s.armor = c.now + 0.8;
        c.buff(c.h, 1, { armor: 35, attack: 350 });
        c.fx(c.o, 180, "storm");
      },
    },
  ],

  // 扫地僧
  O00M: [
    {
      icon: "invoker_tornado", mode: "enemy", cd: 8, mana: 35, range: 450, radius: 300, desc: "狂风卷起目标周围的敌人，造成 4 倍法强伤害和 2 秒眩晕。自己增加 140 攻速，持续 2 秒。",
      cast: c => {
        blast(c, c.p, 300, 4 * c.sp, 2);
        c.fx(c.p, 300, "storm");
        c.buff(c.h, 2, { speed: 140 });
        if (c.alive(c.t)) c.h.MoveToTargetToAttack(c.t);
      },
    },
    {
      icon: "pudge_flesh_heap", mode: "passive", desc: "将每 30 点当前生命转为 1 点额外攻击和 1% 法术增强。每 10 秒重新计算。",
      tick: c => {
        if (active(c, "scripture")) return;
        c.s.scripture = c.now + 10;
        const n = Math.floor(c.h.GetHealth() / 30);
        c.buff(c.h, 10.5, { attack: n, spellAmp: n });
      },
      death: c => { c.s.scripture = 0; },
    },
    {
      icon: "windrunner_powershot", mode: "passive", desc: "普攻有 10% 几率释放龙卷，造成 5 倍法强范围伤害并击晕 0.5 秒。每 33 点攻击额外增加 1% 几率，上限 35%。",
      hit: c => {
        if (!c.chance(Math.min(35, 10 + c.ad / 33))) return;
        blast(c, c.p, 330, 5 * c.sp, 0.5);
        c.fx(c.p, 330, "storm");
      },
    },
    {
      icon: "phantom_assassin_coup_de_grace", mode: "passive", stats: { evasion: 60 }, desc: "获得 60% 闪避。普攻命中有 10% 几率追加 9 倍攻击的纯粹伤害。",
      hit: c => { if (c.chance(10)) c.hit(c.t, 9 * c.ad, "pure"); },
    },
  ],

  // 宇智波·带土
  H01J: [
    {
      icon: "juggernaut_omni_slash", mode: "enemy", cd: 8, mana: 30, range: 800,
      desc: "瞬移至目标身旁，在附近敌人间连续斩击 4 次，每击造成 1.5 倍攻击加 0.5 倍法强伤害。每 300 攻击增加一次，最多 8 次。",
      cast: c => {
        const count = Math.min(8, 4 + Math.floor(c.ad / 300));
        behind(c, c.t);
        c.hit(c.t, c.ad * 1.5 + c.sp * 0.5);
        c.repeat(count - 1, 0.18, i => {
          const candidates = c.enemies(c.pos(c.h), 450);
          if (candidates.length === 0) return;
          const next = candidates[i % candidates.length];
          c.fx(c.pos(next), 110, "dark");
          behind(c, next);
          c.hit(next, c.ad * 1.5 + c.sp * 0.5);
        });
      },
    },
    {
      icon: "faceless_void_backtrack", mode: "passive", desc: "有 25% 几率虚化，完全抵挡来袭伤害，并将攻击者击晕 0.3 秒。外道魔像的攻击提高 30%。",
      block: c => {
        if (!c.chance(25)) return 0;
        c.later(0.03, () => disable(c, c.t, 0.3));
        return c.amount;
      },
    },
    {
      icon: "treant_living_armor", mode: "passive", stats: { attack: 75, manaRegen: 6, spellAmp: 25 },
      desc: "木遁之力常驻，增加 75 攻击、25% 法术增强，每秒额外恢复 6 点法力。",
    },
    {
      icon: "warlock_rain_of_chaos", mode: "self", cd: 25, mana: 90, radius: 1000, desc: "通灵外道魔像 15 秒。降临时对周围造成 5 倍法强伤害并眩晕 2 秒。魔像基础攻击等于法强的 80%，受神威强化。",
      cast: c => {
        c.fx(c.o, 1000, "earth");
        blast(c, c.o, 1000, c.sp * 5, 2);
        c.summon(radial(c, c.o, 0, 1, 140), 15, 0.8 * c.sp * 1.3, c.h.GetMaxHealth(), "golem");
      },
    },
  ],

  // 弗利萨
  H01M: [
    {
      icon: "invoker_chaos_meteor", mode: "point", cd: 14, mana: 45, range: 700, radius: 450,
      desc: "向目标区域倾泻灭绝弹，造成 3 倍攻击加敌人最大生命 15% 的伤害并眩晕 2 秒，生命部分上限 4 倍攻击。",
      cast: c => {
        c.fx(c.p, 450, "dark");
        for (const u of c.enemies(c.p, 450)) {
          c.hit(u, 3 * c.ad + Math.min(c.ad * 4, u.GetMaxHealth() * 0.15));
          disable(c, u, 2);
        }
      },
    },
    {
      icon: "nyx_assassin_spiked_carapace", mode: "point", cd: 13, mana: 25, range: 600, radius: 300,
      desc: "瞬移到目标区域并眩晕敌人 1 秒。常驻 25% 几率完全格挡并反弹伤害，同时眩晕攻击者 0.5 秒。",
      cast: c => {
        c.move(c.h, c.p);
        for (const u of c.enemies(c.p, 300)) disable(c, u, 1);
        c.fx(c.p, 300, "storm");
      },
      block: c => {
        if (!c.chance(25)) return 0;
        recoil(c, 0.5);
        return c.amount;
      },
    },
    {
      icon: "legion_commander_moment_of_courage", mode: "passive", desc: "普攻实伤的 5% 转化为临时战力，每点战力增加 1 攻击、1 攻速和 0.1 护甲。上限 80 点，10 秒内未命中则清空。",
      hit: c => {
        const power = Math.min(80, (active(c, "power") ? c.s.stack : 0) + c.amount * 0.05);
        c.s.stack = power;
        c.s.power = c.now + 10;
        c.buff(c.h, 10, { attack: power, speed: power, armor: power / 10 });
      },
    },
    {
      icon: "terrorblade_metamorphosis", mode: "self", cd: 35, mana: 100, stats: { magicResist: 30, regen: 20 },
      desc: "进入最终形态 11 秒，魔法免疫，增加 100 攻击和 100 攻速，每击追加 1.4 倍攻击伤害。常驻 30% 魔抗，每秒额外回复 20 生命。",
      cast: c => {
        c.s.final = c.now + 11;
        c.buff(c.h, 11, { immune: true, attack: 100, speed: 100 });
        c.fx(c.o, 350, "light");
      },
      hit: c => { if (active(c, "final")) c.hit(c.t, c.ad * 1.4); },
    },
  ],

  // 超级赛亚人之神
  O00L: [
    {
      icon: "huskar_berserkers_blood", mode: "passive", desc: "满血获得一层血统，每损失 10% 生命再加一层，每层增加 10 攻击和 1 护甲。每次阵亡永久增加 5 攻击。",
      death: c => { c.s.revival = (c.s.revival ?? 0) + 5; },
      tick: c => {
        const n = 1 + Math.floor(lost(c.h) * 10 / c.h.GetMaxHealth());
        c.buff(c.h, 0.55, { attack: 10 * n + (c.s.revival ?? 0), armor: n });
      },
    },
    {
      icon: "huskar_inner_fire", mode: "self", cd: 20, mana: 0, desc: "牺牲当前生命 20%，增加相当于施放时攻击两倍的额外攻击和 10 护甲，持续 10 秒。",
      cast: c => {
        sacrifice(c.h, 0.2);
        c.buff(c.h, 10, { attack: 2 * c.ad, armor: 10 });
        c.fx(c.o, 200, "blood");
      },
    },
    {
      icon: "keeper_of_the_light_illuminate", mode: "passive", desc: "普攻有 20% 几率向目标轰出气功波，沿途敌人受到 3.5 倍攻击加 2 倍法强的伤害。",
      hit: c => {
        if (!c.chance(20)) return;
        const end = c.toward(c.o, c.p, 900);
        c.fx(c.p, 180, "light");
        for (const u of c.line(c.o, end, 180)) c.hit(u, c.ad * 3.5 + c.sp * 2);
      },
    },
    {
      icon: "alchemist_chemical_rage", mode: "self", cd: 37, mana: 75, desc: "变身 12 秒，增加 300 攻速、100% 移速和 150 攻击。",
      cast: c => {
        c.buff(c.h, 12, { speed: 300, move: 100, attack: 150 });
        c.fx(c.o, 360, "light");
      },
    },
  ],

  // 堕落天使
  E01K: [
    {
      icon: "magnataur_reverse_polarity", mode: "point", cd: 10, mana: 0, range: 800, radius: 300,
      desc: "消耗当前生命 20%，以光束打击目标区域并将敌人拉到面前，触发黑暗冲击。每段伤害为 1 倍攻击加已损生命的 25%，第二段眩晕 1 秒。",
      cast: c => {
        sacrifice(c.h, 0.2);
        c.s.paradise = c.now + 5;
        const landing = c.toward(c.o, c.p, 145);
        const power = c.ad + lost(c.h) * 0.25;
        c.fx(c.p, 300, "light");
        for (const u of c.enemies(c.p, 300)) {
          c.hit(u, power);
          if (c.alive(u)) c.move(u, landing);
        }
        c.later(0.3, () => {
          blast(c, landing, 250, power, 1);
          c.fx(landing, 250, "dark");
        });
      },
    },
    {
      icon: "enigma_demonic_conversion", mode: "point", cd: 4, mana: 0, range: 600,
      desc: "消耗当前生命 20%，召唤反叛天使战斗 10 秒。攻击为 0.5 倍法强加已损生命的 10%。",
      cast: c => {
        sacrifice(c.h, 0.2);
        c.s.paradise = c.now + 5;
        c.summon(c.p, 10, c.sp * 0.5 + lost(c.h) / 10, 450, "spirit");
        c.fx(c.p, 140, "light");
      },
    },
    {
      icon: "night_stalker_darkness", mode: "self", cd: 25, mana: 0,
      desc: "消耗当前生命 20%，飞行 10 秒，增加 30% 移速，每击附带 1 倍攻击伤害。每次施法后 5 秒内下一击造成范围伤害。受到普攻有 15% 几率回复 1 倍攻击的生命。",
      cast: c => {
        sacrifice(c.h, 0.2);
        c.s.paradise = c.now + 5;
        c.s.wings = c.now + 10;
        c.buff(c.h, 10, { flying: true, move: 30 });
      },
      hit: c => {
        if (active(c, "wings")) c.hit(c.t, c.ad);
        if (!active(c, "paradise")) return;
        c.s.paradise = 0;
        c.aoe(c.p, 300, c.ad + lost(c.h) * 0.2);
      },
      hurt: c => { if (c.chance(15)) c.heal(c.h, c.ad); },
    },
    {
      icon: "dazzle_shallow_grave", mode: "self", cd: 50, mana: 90, radius: 600,
      desc: "生命降至 1 点，进入 5 秒不死禁锢，嘲讽周围敌人并召唤 4 名幻影战斗 12 秒。禁锢结束时恢复半血并提高攻击。被动每 80 秒可免除一次致命伤害并无敌 3 秒。",
      cast: c => {
        c.s.paradise = c.now + 10;
        c.h.SetHealth(1);
        c.buff(c.h, 5, { root: true, disarm: true, silence: true, incoming: -100 }, "prison");
        c.fx(c.o, 600, "dark");
        for (let i = 0; i < 4; i++) c.summon(radial(c, c.o, i, 4, 180), 12, 0.75 * c.ad, 500, "spirit");
        c.repeat(10, 0.45, () => {
          for (const u of c.enemies(c.o, 600)) {
            c.buff(u, 0.55, { taunt: true }, "taunt");
            u.MoveToTargetToAttack(c.h);
          }
        });
        c.later(5, () => {
          c.heal(c.h, c.h.GetMaxHealth() * 0.5);
          c.buff(c.h, 10, { attack: c.ad }, "rebirth");
        });
      },
      block: c => {
        if (active(c, "lastLife") || c.amount < c.h.GetHealth()) return 0;
        c.s.lastLife = c.now + 80;
        c.buff(c.h, 3, { invulnerable: true }, "rescue");
        return c.amount;
      },
    },
  ],

  // 四糸乃
  H01Q: [
    {
      icon: "morphling_waveform", mode: "point", cd: 10, mana: 20, range: 700, radius: 360,
      desc: "水波向中心汇聚，造成 3 倍法强伤害并击晕 1.5 秒。未命中则增加 35% 移速 4 秒。",
      cast: c => {
        const power = icePower(c);
        const found = c.enemies(c.p, 360);
        if (found.length === 0) c.buff(c.h, 4, { move: 35 });
        c.fx(c.p, 360, "ice");
        for (const u of found) {
          c.move(u, c.toward(c.pos(u), c.p, c.dist(c.pos(u), c.p) * 0.7));
          c.hit(u, 3 * power);
          disable(c, u, 1.5);
        }
      },
    },
    {
      icon: "lich_frost_nova", mode: "point", cd: 10, mana: 40, range: 1200,
      desc: "沿选定方向依次引爆 6 团冰雪，爆炸半径 220，每次造成 2 倍法强伤害。",
      cast: c => {
        const power = icePower(c);
        c.repeat(6, 0.13, i => {
          const p = c.toward(c.o, c.p, 200 * i);
          c.fx(p, 220, "ice");
          c.aoe(p, 220, 2 * power);
        });
      },
    },
    {
      icon: "crystal_maiden_frostbite", mode: "self", cd: 20, mana: 75, radius: 700,
      desc: "神赐令 8 秒内下一个伤害技能威力翻倍。每次施法冻结周围敌人 1 秒，并得到相当于 1.5 倍法强的护盾，持续 3 秒。",
      cast: c => {
        freezeOnCast(c);
        c.s.grace = c.now + 8;
        c.fx(c.o, 700, "ice");
      },
    },
    {
      icon: "crystal_maiden_freezing_field", mode: "point", cd: 40, mana: 130, range: 1000, radius: 550, stats: { incoming: -35 },
      desc: "召唤冰结傀儡，1 秒后引爆碎冰造成 8 倍法强范围伤害。被动减少受到伤害的 35%。",
      cast: c => {
        const power = icePower(c);
        c.summon(c.p, 1, 0, 450, "golem");
        c.later(1, () => {
          c.aoe(c.p, 550, 8 * power);
          c.fx(c.p, 550, "ice");
        });
      },
    },
  ],

  // 亚丝娜
  E01L: [
    {
      icon: "bloodseeker_thirst", mode: "passive", desc: "累计受到相当于最大生命 10% 的普攻伤害后，下一击溅射、吸血、破甲并眩晕目标，额外造成 2 倍攻击纯粹伤害。最多储存 10 层。",
      hurt: storePain, hit: consumePain,
    },
    {
      icon: "templar_assassin_meld", mode: "self", cd: 12, mana: 25,
      desc: "6 秒内增加 100 攻速，锁定 700 内的攻击目标时闪至其背后。背击额外造成 1 倍攻击伤害，侧击额外造成 0.5 倍。",
      cast: c => {
        c.s.flash = c.now + 6;
        c.buff(c.h, 6, { speed: 100 });
      },
      tick: c => {
        if (!active(c, "flash") || active(c, "blinkLock")) return;
        const u = c.h.GetAttackTarget();
        if (!u || !c.alive(u) || u.GetTeamNumber() === c.h.GetTeamNumber() || c.dist(c.o, c.pos(u)) > 700) return;
        c.s.blinkLock = c.now + 0.75;
        behind(c, u);
      },
      hit: c => {
        const v = c.t.GetForwardVector();
        const dot = ((c.o.x - c.p.x) * v.x + (c.o.y - c.p.y) * v.y) / Math.max(1, c.dist(c.o, c.p));
        if (dot < 0.5) c.hit(c.t, c.ad * (dot < -0.5 ? 1 : 0.5), "physical");
      },
    },
    {
      icon: "abaddon_aphotic_shield", mode: "passive", desc: "25% 几率完全格挡并反弹伤害，击退敌人 200 距离、眩晕 1 秒，自身恢复 4% 最大生命。每损失 15% 生命，每秒多回复 1% 最大生命。",
      block: c => {
        if (!c.chance(25)) return 0;
        recoil(c, 1);
        c.later(0.03, () => {
          if (c.alive(c.t)) c.move(c.t, c.toward(c.p, c.o, -200));
          c.heal(c.h, c.h.GetMaxHealth() * 0.04);
        });
        return c.amount;
      },
      tick: c => {
        const max = c.h.GetMaxHealth();
        const layers = Math.floor(lost(c.h) / (0.15 * max));
        if (layers > 0) c.heal(c.h, layers * 0.01 * max * c.dt);
      },
    },
    {
      icon: "ursa_fury_swipes", mode: "self", cd: 35, mana: 75,
      desc: "施展十一连击，魔法免疫并大幅提速。第一击附加半倍法强伤害，后续每击比前一击强 30%。换目标、打满 11 击或经过 20 秒结束。",
      cast: c => {
        c.s.hymn = c.now + 20;
        c.s.combo = 0;
        c.s.focus = -1;
        c.buff(c.h, 0.45, { immune: true, speed: 300, move: 100 });
      },
      tick: c => { if (active(c, "hymn")) c.buff(c.h, 0.45, { immune: true, speed: 300, move: 100 }); },
      hit: c => {
        if (!active(c, "hymn")) return;
        if (c.s.focus !== -1 && c.s.focus !== c.t.entindex()) {
          c.s.hymn = 0;
          return;
        }
        c.s.focus = c.t.entindex();
        c.hit(c.t, 0.5 * c.sp * Math.pow(1.3, c.s.combo), "physical");
        c.s.combo++;
        if (c.s.combo >= 11) c.s.hymn = 0;
      },
    },
  ],

  // 百夜丶优一郎
  E01M: [
    {
      icon: "spirit_breaker_charge_of_darkness", mode: "enemy", cd: 12, mana: 30, range: 625, radius: 500,
      desc: "冲向目标，范围造成 5 倍攻击伤害与 2 秒眩晕。每累计承受 10% 最大生命的普攻伤害，获得一次溅射、吸血、破甲、重击与纯粹追加伤害。",
      cast: c => {
        c.move(c.h, c.toward(c.p, c.o, 95));
        blast(c, c.p, 500, c.ad * 5, 2);
        c.fx(c.p, 500, "earth");
      },
      hurt: storePain, hit: consumePain,
    },
    {
      icon: "void_spirit_dissimilate", mode: "point", cd: 15, mana: 35, range: 800, radius: 350, stats: { attack: 50 },
      desc: "瞬移并造成 4.25 倍攻击的范围伤害和 2 秒眩晕。常驻 50 攻击，普攻有 20% 几率召出幽鬼，追加 1.25 倍攻击伤害并眩晕 1 秒。",
      cast: c => {
        c.move(c.h, c.p);
        blast(c, c.p, 350, c.ad * 4.25, 2);
        c.fx(c.p, 350, "dark");
      },
      hit: c => {
        if (!c.chance(20)) return;
        c.hit(c.t, 1.25 * c.ad);
        disable(c, c.t, 1);
      },
    },
    {
      icon: "life_stealer_rage", mode: "self", cd: 24, mana: 65, radius: 500,
      desc: "幽鬼化 8 秒，获得 100 攻速与 100% 移速，普攻吸血并追加 3 倍攻击的物理伤害。平时普攻有 25% 几率对身边敌人造成 1.5 倍攻击伤害。",
      cast: c => {
        c.s.demon = c.now + 8;
        c.buff(c.h, 8, { speed: 100, move: 100 });
        c.fx(c.o, 500, "dark");
      },
      hit: c => {
        if (active(c, "demon")) {
          c.heal(c.h, c.amount);
          c.hit(c.t, 3 * c.ad, "physical");
        }
        if (c.chance(25)) c.aoe(c.o, 500, c.ad * 1.5);
      },
    },
    {
      icon: "omniknight_guardian_angel", mode: "self", cd: 40, mana: 110,
      desc: "炽天使形态维持 10 秒，魔法免疫并大幅提速，攻击附带 4 倍物理与 2 倍魔法伤害。连续命中每层增加 10 攻击，最多 10 层。受击有 25% 几率格挡反击，濒危时自动无敌 3 秒。",
      cast: c => {
        c.s.seraph = c.now + 10;
        c.buff(c.h, 10, { immune: true, move: 100, speed: 300 });
        c.fx(c.o, 400, "light");
      },
      hit: c => {
        c.s.chain = Math.min(10, (active(c, "chainTime") ? c.s.chain : 0) + 1);
        c.s.chainTime = c.now + 8;
        c.buff(c.h, 8, { attack: 10 * c.s.chain }, "chain");
        if (!active(c, "seraph")) return;
        c.hit(c.t, 4 * c.ad, "physical");
        c.hit(c.t, 2 * c.ad);
      },
      block: c => {
        if (c.chance(25)) {
          recoil(c, 1);
          c.later(0.03, () => c.heal(c.h, c.h.GetMaxHealth() * 0.03));
          return c.amount;
        }
        if (c.h.GetHealth() - c.amount >= c.h.GetMaxHealth() * 0.3 || active(c, "angelGuard")) return 0;
        c.s.angelGuard = c.now + 60;
        c.buff(c.h, 3, { invulnerable: true }, "angelGuard");
        return c.amount;
      },
    },
  ],

  // 五代目火影
  O00I: [
    {
      icon: "omniknight_purification", mode: "self", cd: 5, mana: 0, desc: "切换疾风掌与仙掌术。疾风掌增加 30 攻速和 30% 移速。仙掌术使普攻有 25% 几率为附近生命比例最低的队友恢复 2 倍攻击加 1 倍法强的生命。",
      cast: c => {
        c.s.medic = c.s.medic === 1 ? 0 : 1;
        c.fx(c.o, 180, c.s.medic === 1 ? "heal" : "storm");
      },
      tick: c => { if (c.s.medic !== 1) c.buff(c.h, 0.5, { speed: 30, move: 30 }); },
      hit: c => {
        if (c.s.medic !== 1 || !c.chance(25)) return;
        let target: U = c.h;
        for (const u of c.allies(c.o, 650)) {
          if (u.GetHealth() / u.GetMaxHealth() < target.GetHealth() / target.GetMaxHealth()) target = u;
        }
        c.heal(target, 2 * c.ad + c.sp);
        c.fx(c.pos(target), 180, "heal");
      },
    },
    {
      icon: "tiny_grow", mode: "passive", stats: { armor: 15 }, desc: "获得 15 护甲，每次普攻追加 50% 攻击的物理伤害。",
      hit: c => c.hit(c.t, c.ad * 0.5, "physical"),
    },
    {
      icon: "centaur_hoof_stomp", mode: "passive", desc: "每第 10 次普攻释放痛天脚，造成 6 倍攻击的范围伤害和 2 秒眩晕。",
      hit: c => {
        c.s.kick = ((c.s.kick ?? 0) + 1) % 10;
        if (c.s.kick !== 0) return;
        blast(c, c.p, 350, 6 * c.ad, 2);
        c.fx(c.p, 350, "earth");
      },
    },
    {
      icon: "abaddon_borrowed_time", mode: "self", cd: 30, mana: 70, desc: "解开百豪之印，11 秒内增加 100 攻击和每秒 40 生命回复，来袭伤害至多将生命降至 1 点。",
      cast: c => {
        c.s.immortal = c.now + 11;
        c.buff(c.h, 11, { attack: 100, regen: 40 });
        c.fx(c.o, 300, "heal");
      },
      block: c => active(c, "immortal") ? Math.max(0, c.amount - c.h.GetHealth() + 1) : 0,
    },
  ],

  // 虎痴
  N01I: [
    {
      icon: "lina_dragon_slave", mode: "point", cd: 6, mana: 0, range: 950, desc: "消耗当前生命 12.5%，挥出刀气，直线上所有敌人受到 3 倍攻击的物理伤害。",
      cast: c => {
        sacrifice(c.h, 0.125);
        const end = c.toward(c.o, c.p, 950);
        for (const u of c.line(c.o, end, 175)) c.hit(u, 3 * c.ad, "physical");
        c.fx(c.p, 175, "fire");
      },
    },
    {
      icon: "faceless_void_time_walk", mode: "self", cd: 15, mana: 20, radius: 300, desc: "回到 3 秒前的位置、生命与法力状态，将期间承受普攻伤害的 150% 反馈给回溯地点附近的敌人。",
      tick: recordTiger,
      hurt: c => { c.s.totalTaken = (c.s.totalTaken ?? 0) + c.amount; },
      death: c => { c.s.recorded = 0; c.s.index = 0; },
      cast: c => {
        const s = c.s;
        if ((s.recorded ?? 0) === 0) recordTiger(c);
        const i = s.recorded === 13 ? s.index : 0;
        const p = Vector(s["x" + i], s["y" + i], s["z" + i]);
        const damage = Math.max(0, (s.totalTaken ?? 0) - s["taken" + i]) * 1.5;
        c.move(c.h, p);
        c.h.SetHealth(Math.max(1, Math.min(c.h.GetMaxHealth(), s["life" + i])));
        c.h.SetMana(Math.min(c.h.GetMaxMana(), s["mana" + i]));
        c.fx(p, 300, "storm");
        if (damage > 0) c.aoe(p, 300, damage, "pure");
      },
    },
    {
      icon: "bloodseeker_blood_bath", mode: "passive", desc: "每损失 1% 生命，获得 1 点攻击和 1 点攻击速度。",
      tick: c => {
        const n = Math.floor(100 * lost(c.h) / c.h.GetMaxHealth());
        c.buff(c.h, 0.6, { speed: n, attack: n });
      },
    },
    {
      icon: "phoenix_supernova", mode: "self", cd: 33, mana: 75, stats: { armor: 10 },
      desc: "披上羽衣，增加 800 最大生命，立即治疗 800 并魔法免疫 11 秒。常驻 10 护甲，对近战物理伤害减免 30%，受近战普攻时反弹 1 倍自身攻击。",
      cast: c => {
        c.buff(c.h, 11, { health: 800, immune: true });
        c.heal(c.h, 800);
        c.fx(c.o, 280, "fire");
      },
      block: c => c.isPhysical && !c.t.IsRangedAttacker() ? 0.3 * c.amount : 0,
      hurt: c => { if (!c.t.IsRangedAttacker()) c.hit(c.t, c.ad, "physical"); },
    },
  ],

  // 晓之朱雀
  H014: [
    {
      icon: "dragon_knight_breathe_fire", mode: "point", cd: 8, mana: 20, range: 900,
      desc: "向正前方喷出火球，直线敌人受到 2 倍法强伤害并眩晕 2 秒。开眼时冷却降至 3 秒。",
      cast: c => {
        eyeCooldown(c, 3);
        c.fx(c.p, 240, "fire");
        for (const u of c.line(c.o, c.toward(c.o, c.p, 900), 200)) {
          c.hit(u, 2 * c.sp);
          disable(c, u, 2);
        }
      },
    },
    {
      icon: "jakiro_macropyre", mode: "point", cd: 13, mana: 50, range: 650, radius: 500,
      desc: "天照灼烧目标区域 8 秒，每秒造成 1 倍法强伤害。开眼时冷却降至 5 秒。",
      cast: c => {
        eyeCooldown(c, 5);
        c.fx(c.p, 500, "dark");
        c.repeat(8, 1, () => {
          c.aoe(c.p, 500, c.sp);
          c.fx(c.p, 500, "fire");
        });
      },
    },
    {
      icon: "silencer_last_word", mode: "enemy", cd: 16, mana: 60, range: 650,
      desc: "令目标陷入月读，沉默 5 秒并造成 3 倍法强伤害。开眼时冷却降至 6 秒。",
      cast: c => {
        eyeCooldown(c, 6);
        c.buff(c.t, 5, { silence: true });
        c.hit(c.t, 3 * c.sp);
        c.fx(c.p, 135, "dark");
      },
    },
    {
      icon: "invoker_exort", mode: "self", cd: 25, mana: 100, stats: { evasion: 60 },
      desc: "开启写轮眼，立即刷新前三项技能并缩短后续冷却，获得 100% 法术增强，持续 10 秒。常驻 60% 闪避。",
      cast: c => {
        c.s.eye = c.now + 10;
        for (let i = 0; i < 3; i++) c.ready(i);
        c.buff(c.h, 10, { spellAmp: 100 });
        c.fx(c.o, 250, "blood");
      },
    },
  ],

  // 蕾斯蒂亚
  N01J: [
    {
      icon: "razor_plasma_field", mode: "point", cd: 7, mana: 25, range: 800, radius: 400,
      desc: "雷球轰炸目标区域，造成 3 倍攻击伤害并眩晕 1.5 秒。",
      cast: c => {
        c.fx(c.p, 400, "storm");
        blast(c, c.p, 400, 3 * c.ad, 1.5);
      },
    },
    {
      icon: "zuus_arc_lightning", mode: "passive", desc: "普攻有 25% 几率引发闪雷，造成 2.8 倍攻击的范围伤害和 0.5 秒眩晕，恢复实际伤害 50% 的生命。闪雷击杀有 20% 几率永久增加 1 攻击。",
      hit: c => {
        if (!c.chance(25)) return;
        c.fx(c.o, 350, "storm");
        for (const u of c.enemies(c.o, 350)) {
          const damage = c.hit(u, 2.8 * c.ad);
          c.heal(c.h, 0.5 * damage);
          disable(c, u, 0.5);
          if (!c.alive(u) && c.chance(20)) {
            c.s.kills = (c.s.kills ?? 0) + 1;
            c.buff(c.h, -1, { attack: c.s.kills }, "stormPower");
          }
        }
      },
      tick: c => {
        if ((c.s.kills ?? 0) > 0 && !active(c, "stormRefresh")) {
          c.s.stormRefresh = c.now + 1;
          c.buff(c.h, -1, { attack: c.s.kills }, "stormPower");
        }
      },
    },
    {
      icon: "silencer_glaives_of_wisdom", mode: "enemy", cd: 10, mana: 40, range: 1200,
      desc: "羽翼化刃，对目标造成 5 倍攻击的纯粹伤害，使其无法攻击或施法 2 秒。",
      cast: c => {
        c.buff(c.t, 2, { disarm: true, silence: true });
        c.hit(c.t, c.ad * 5, "pure");
        c.fx(c.p, 140, "dark");
      },
    },
    {
      icon: "sven_gods_strength", mode: "self", cd: 45, mana: 100, desc: "释放魔剑之力，攻击提高 100 点，法术增强提高 100%，持续 15 秒。",
      cast: c => {
        c.buff(c.h, 15, { attack: 100, spellAmp: 100 });
        c.fx(c.o, 325, "dark");
      },
    },
  ],

  // 焰魔。燃烧记录按施法者和目标隔离，光燃只能收回自己的火焰。
  N01K: [
    {
      icon: "ember_spirit_flame_guard", mode: "self", cd: 5, mana: 20, radius: 375,
      desc: "挥斧造成 2 倍攻击伤害并点燃周围敌人。燃烧每 0.5 秒造成 0.45 倍法强伤害，持续 2 秒，重复施加刷新。",
      cast: c => {
        c.fx(c.o, 375, "fire");
        for (const u of c.enemies(c.o, 375)) {
          c.hit(u, 2 * c.ad);
          ignite(c, u);
        }
      },
    },
    {
      icon: "jakiro_dual_breath", mode: "point", cd: 12, mana: 35, range: 650,
      desc: "向前方劈出焰潮，造成 4 倍攻击伤害，命中者燃烧 2 秒。",
      cast: c => {
        const end = c.toward(c.o, c.p, 650);
        c.fx(end, 260, "fire");
        for (const u of c.line(c.o, end, 225)) {
          c.hit(u, c.ad * 4);
          ignite(c, u);
        }
      },
    },
    {
      icon: "ember_spirit_sleight_of_fist", mode: "enemy", cd: 8, mana: 40, range: 650,
      desc: "跳斩目标，造成 5 倍攻击伤害。若目标正受自己的燃烧影响，熄灭火焰并立即刷新此技能。",
      cast: c => {
        const key = burnKey(c.t);
        if (active(c, key)) {
          delete c.s[key];
          c.ready(2);
        }
        c.move(c.h, c.toward(c.p, c.o, 90));
        c.hit(c.t, 5 * c.ad);
        c.fx(c.p, 185, "fire");
      },
    },
    {
      icon: "lina_fiery_soul", mode: "passive", desc: "普攻或受到普攻时，有 25% 几率点燃对方，持续 2 秒。可与光燃联动。",
      hit: c => { if (c.chance(25)) ignite(c, c.t); },
      hurt: c => { if (c.chance(25)) ignite(c, c.t); },
    },
  ],

  // 虚化
  O00J: [
    {
      icon: "queenofpain_sonic_wave", mode: "point", cd: 7, mana: 25, range: 850,
      desc: "向前喷射灵压，对路径上的敌人造成 4 倍攻击伤害并击退 240 距离。",
      cast: c => {
        c.fx(c.p, 175, "dark");
        for (const u of c.line(c.o, c.toward(c.o, c.p, 850), 165)) {
          c.hit(u, c.ad * 4);
          if (c.alive(u)) c.move(u, c.toward(c.pos(u), c.o, -240));
        }
      },
    },
    {
      icon: "weaver_time_lapse", mode: "self", cd: 27, mana: 30, desc: "瞬间恢复已损生命的 65%，接下来 4 秒每秒恢复 4% 最大生命。",
      cast: c => {
        c.heal(c.h, 0.65 * lost(c.h));
        c.buff(c.h, 4, { regen: 0.04 * c.h.GetMaxHealth() });
        c.fx(c.o, 280, "heal");
      },
    },
    {
      icon: "phantom_assassin_phantom_strike", mode: "passive", desc: "锁定距离 300 至 600 的攻击目标时，瞬移到其身后并造成 4 倍攻击的物理伤害，内置冷却 4 秒。",
      tick: c => {
        if (active(c, "sound") || c.h.IsStunned() || c.h.IsRooted()) return;
        const u = c.h.GetAttackTarget() ?? c.h.GetAggroTarget();
        if (!u || !c.alive(u) || u.GetTeamNumber() === c.h.GetTeamNumber() || u.IsBuilding()) return;
        const d = c.dist(c.o, c.pos(u));
        if (d < 300 || d > 600) return;
        c.s.sound = c.now + 4;
        behind(c, u);
        c.hit(u, 4 * c.ad, "physical");
        c.fx(c.pos(u), 150, "dark");
      },
    },
    {
      icon: "disruptor_kinetic_field", mode: "self", cd: 40, mana: 85, radius: 300,
      desc: "灵压环绕自身 6 秒，每秒将身边的敌人震退 400 距离，造成 5 倍攻击伤害与 1 秒眩晕。",
      cast: c => {
        c.repeat(6, 1, () => {
          const here = c.pos(c.h);
          c.fx(here, 300, "dark");
          for (const u of c.enemies(here, 300)) {
            c.hit(u, c.ad * 5);
            disable(c, u, 1);
            if (c.alive(u)) c.move(u, c.toward(c.pos(u), here, -400));
          }
        });
      },
    },
  ],

  // 半人半灵
  N01L: [
    {
      icon: "ember_spirit_fire_remnant", mode: "point", cd: 12, mana: 25, range: 625,
      desc: "沿直线突进并造成 3 倍攻击伤害，留下持续 3.5 秒的樱色剑痕，每 0.5 秒造成 0.35 倍攻击伤害。",
      cast: c => {
        for (const u of c.line(c.o, c.p, 145)) c.hit(u, 3 * c.ad, "physical");
        c.move(c.h, c.p);
        c.repeat(7, 0.5, i => {
          c.fx(c.toward(c.o, c.p, c.dist(c.o, c.p) * i / 7), 145, "blood");
          for (const u of c.line(c.o, c.p, 145)) c.hit(u, 0.35 * c.ad, "physical");
        });
      },
    },
    {
      icon: "pangolier_lucky_shot", mode: "self", cd: 11, mana: 25,
      desc: "2 秒内免疫至多两次伤害，格挡 800 内攻击后自动触发六道幻影。反击眩晕 1 秒，连续斩击 6 次，每击 1 倍攻击伤害，收刀时出现在对手身后。",
      cast: c => {
        c.s.parry = c.now + 2;
        c.s.blocks = 2;
        c.s.returned = 0;
        c.fx(c.o, 210, "light");
      },
      block: c => {
        if (!active(c, "parry") || (c.s.blocks ?? 0) < 1) return 0;
        c.s.blocks--;
        if (c.s.returned !== 1 && c.dist(c.o, c.p) <= 800 && c.t.GetTeamNumber() !== c.h.GetTeamNumber()) {
          c.s.returned = 1;
          c.repeat(6, 0.12, i => {
            if (!c.alive(c.t)) return;
            if (i === 1) disable(c, c.t, 1);
            if (i === 6) behind(c, c.t);
            c.fx(c.pos(c.t), 110, "light");
            c.hit(c.t, c.ad, "physical");
          });
        }
        return c.amount;
      },
    },
    {
      icon: "kunkka_tidebringer", mode: "enemy", cd: 6, mana: 35, range: 650, radius: 375,
      desc: "先造成 3 倍攻击的单体伤害。若目标在 0.65 秒后仍存活，剑芒爆发，对其周围造成 4.5 倍攻击的物理伤害。",
      cast: c => {
        c.hit(c.t, 3 * c.ad, "physical");
        c.later(0.65, () => {
          if (!c.alive(c.t)) return;
          c.fx(c.pos(c.t), 375, "light");
          c.aoe(c.pos(c.t), 375, c.ad * 4.5, "physical");
        });
      },
    },
    {
      icon: "juggernaut_omni_slash", mode: "enemy", cd: 36, mana: 100, range: 700, radius: 350,
      desc: "将目标击晕 1 秒，突进至身后连斩 7 次，每次造成 1 倍攻击物理伤害。最后引爆剑芒，范围造成 8 倍攻击伤害。",
      cast: c => {
        disable(c, c.t, 1);
        c.repeat(7, 0.13, i => {
          if (!c.alive(c.t)) return;
          if (i === 1) behind(c, c.t);
          const center = c.pos(c.t);
          c.fx(radial(c, center, i, 7, 100), 125, "blood");
          c.hit(c.t, c.ad, "physical");
          if (i === 7) {
            c.aoe(center, 350, 8 * c.ad, "physical");
            c.fx(center, 350, "light");
          }
        });
      },
    },
  ],

  // 夜刀神十香
  E00Y: [
    {
      icon: "earthshaker_echo_slam", mode: "self", cd: 13, mana: 30, radius: 500, desc: "震动空间，对周围造成 4.5 倍攻击伤害，降低敌方 80 攻速和 80% 移速，持续 3 秒。",
      cast: c => {
        c.fx(c.o, 500, "dark");
        for (const u of c.enemies(c.o, 500)) {
          c.hit(u, 4.5 * c.ad);
          c.buff(u, 3, { speed: -80, move: -80 });
        }
      },
    },
    {
      icon: "ursa_fury_swipes", mode: "passive", desc: "连续命中同一目标分别追加 0.75、1.5、3 倍攻击的纯粹伤害。第三击波及周围 300 的敌人，之后冷却 2 秒。",
      hit: c => {
        if (active(c, "lock")) return;
        const n = c.s.foe === c.t.entindex() ? (c.s.streak ?? 0) + 1 : 1;
        c.s.foe = c.t.entindex();
        c.s.streak = n;
        if (n < 3) {
          c.hit(c.t, 0.75 * n * c.ad, "pure");
          return;
        }
        c.s.lock = c.now + 2;
        c.s.streak = 0;
        c.fx(c.p, 300, "dark");
        c.aoe(c.p, 300, 3 * c.ad, "pure");
      },
    },
    {
      icon: "tidehunter_kraken_shell", mode: "passive", stats: { incoming: -30 }, desc: "受到伤害降低 30%，受到普攻时有 15% 几率恢复 5% 最大生命并增加 10 攻击。持续 8 秒，最多 5 层。",
      hurt: c => {
        if (!c.chance(15)) return;
        c.heal(c.h, c.h.GetMaxHealth() * 0.05);
        c.s.plates = Math.min(5, (active(c, "dress") ? c.s.plates : 0) + 1);
        c.s.dress = c.now + 8;
        c.buff(c.h, 8, { attack: 10 * c.s.plates });
      },
    },
    {
      icon: "magnataur_shockwave", mode: "point", cd: 37, mana: 90, range: 900, desc: "解放终焉之剑，发出一道冲击波，沿途造成 7 倍攻击纯粹伤害。自身攻击翻倍，持续 9 秒。",
      cast: c => {
        c.buff(c.h, 9, { attack: c.ad });
        c.fx(c.p, 240, "dark");
        for (const u of c.line(c.o, c.toward(c.o, c.p, 900), 240)) c.hit(u, c.ad * 7, "pure");
      },
    },
  ],

  // 诱宵美九
  N01M: [
    {
      icon: "naga_siren_song_of_the_siren", mode: "self", cd: 11, mana: 45, radius: 500,
      desc: "以歌声控制周围敌人 2 秒，使其无法行动并受到 3.5 倍法强伤害。",
      cast: c => {
        blast(c, c.o, 500, c.sp * 3.5, 2);
        c.fx(c.o, 500, "light");
      },
    },
    {
      icon: "death_prophet_carrion_swarm", mode: "point", cd: 17, mana: 55, range: 700,
      desc: "释放直线音波，造成 4.5 倍法强伤害，命中者在接下来 5 秒受到的伤害提高 45%。",
      cast: c => {
        for (const u of c.line(c.o, c.toward(c.o, c.p, 700), 190)) {
          c.hit(u, 4.5 * c.sp);
          c.buff(u, 5, { incoming: 45 });
          c.fx(c.pos(u), 130, "light");
        }
      },
    },
    {
      icon: "ogre_magi_bloodlust", mode: "ally", cd: 14, mana: 65, range: 500, stats: { manaRegen: 5 },
      desc: "赋予友军 5 秒魔法免疫，增加等于其攻击力的额外攻击。对自己使用改为增加 50 攻击、50 攻速和 50% 法术增强。常驻每秒 5 法力回复。",
      cast: c => {
        if (c.t === c.h) c.buff(c.h, 5, { immune: true, attack: 50, speed: 50, spellAmp: 50 });
        else c.buff(c.t, 5, { immune: true, attack: c.t.GetAverageTrueAttackDamage(undefined) });
        c.fx(c.p, 210, "heal");
      },
    },
    {
      icon: "chen_hand_of_god", mode: "self", cd: 30, mana: 120, radius: 1500,
      desc: "为 1500 内队友增加等于法强的攻击和 5 倍法强护盾，持续 12 秒。对 800 内敌人造成 6 倍法强伤害并眩晕 1.5 秒。",
      cast: c => {
        for (const u of c.allies(c.o, 1500)) {
          c.buff(u, 12, { attack: c.sp });
          c.shield(u, 12, 5 * c.sp);
          c.fx(c.pos(u), 160, "heal");
        }
        blast(c, c.o, 800, c.sp * 6, 1.5);
        c.fx(c.o, 800, "light");
      },
    },
  ],

  // 遗忘者。物编只有问号，前三招参考 J23150–23287，第四招采用命中短控。
  N01S: [
    {
      icon: "abaddon_death_coil", mode: "both", cd: 6, mana: 20, range: 1200,
      desc: "言灵通常治疗友军或伤害敌人，威力等于 2.5 倍攻击加 2.5 倍法强。每六次约有一次失忆，改为恢复敌人少量生命或对友军只施加短暂减速。",
      cast: c => {
        const ally = c.t.GetTeamNumber() === c.h.GetTeamNumber();
        const power = 2.5 * (c.ad + c.sp);
        if (!c.chance(100 / 6)) {
          if (ally) c.heal(c.t, power);
          else c.hit(c.t, power);
        } else if (ally) c.buff(c.t, 0.5, { move: -10 });
        else c.t.Heal(power * 0.15, c.a);
      },
    },
    {
      icon: "razor_static_link", mode: "both", cd: 10, mana: 50, range: 1200,
      desc: "5 秒内借防换攻，自己减少 8 护甲并增加 80 攻击。友军目标获得 8 护甲和 80 攻击，敌方目标减少 8 护甲但增加 40 攻击。",
      cast: c => {
        c.buff(c.h, 5, { armor: -8, attack: 80 }, "borrow");
        const ally = c.t.GetTeamNumber() === c.h.GetTeamNumber();
        c.buff(c.t, 5, { armor: ally ? 8 : -8, attack: ally ? 80 : 40 }, "lend");
      },
    },
    {
      icon: "enchantress_impetus", mode: "passive", desc: "距离目标越近，普攻附加伤害越高。每拉近 100 距离增加 0.25 倍法强，最少 0.25 倍，最多 3 倍。",
      hit: c => c.hit(c.t, c.sp * Math.max(0.25, 3 - c.dist(c.o, c.p) / 400), "physical"),
    },
    {
      icon: "drow_ranger_frost_arrows", mode: "passive", desc: "遗忘的冰封弹使普攻命中的目标短暂眩晕 0.25 秒，随后减速 35%，持续 1.5 秒。",
      hit: c => {
        disable(c, c.t, 0.25);
        c.buff(c.t, 1.75, { move: -35 }, "frozen");
        c.fx(c.p, 95, "ice");
      },
    },
  ],

  // 白鬼院
  E00M: [
    {
      icon: "elder_titan_echo_stomp", mode: "passive", desc: "普攻有 20% 几率封锁目标，造成 1 倍攻击伤害并眩晕 0.5 秒。",
      hit: c => {
        if (!c.chance(20)) return;
        c.hit(c.t, c.ad);
        disable(c, c.t, 0.5);
      },
    },
    {
      icon: "sven_great_cleave", mode: "passive", desc: "普攻有 20% 几率横扫周围 450 距离的敌人，造成 2 倍攻击物理伤害。",
      hit: c => {
        if (!c.chance(20)) return;
        c.aoe(c.o, 450, c.ad * 2, "physical");
        c.fx(c.o, 450, "blood");
      },
    },
    {
      icon: "axe_berserkers_call", mode: "passive", desc: "受到普攻时有 40% 几率回复 3% 最大生命，并增加 10 攻击和 2 护甲。持续 7 秒，最多叠加 5 层。",
      hurt: c => {
        if (!c.chance(40)) return;
        c.heal(c.h, c.h.GetMaxHealth() * 0.03);
        c.s.blessing = Math.min(5, (active(c, "mercy") ? c.s.blessing : 0) + 1);
        c.s.mercy = c.now + 7;
        c.buff(c.h, 7, { attack: 10 * c.s.blessing, armor: 2 * c.s.blessing });
      },
    },
    {
      icon: "juggernaut_blade_dance", mode: "self", cd: 45, mana: 80, desc: "开启 15 秒终极时刻，攻击变为 2.5 倍。每次攻击额外造成目标 3% 最大生命伤害，上限 2 倍攻击。",
      cast: c => {
        c.s.finale = c.now + 15;
        c.buff(c.h, 15, { attack: c.ad * 1.5 });
        c.fx(c.o, 325, "light");
      },
      hit: c => {
        if (active(c, "finale")) c.hit(c.t, Math.min(c.ad * 2, c.t.GetMaxHealth() * 0.03));
      },
    },
  ],

  // 神之力
  H01E: [
    {
      icon: "treant_overgrowth", mode: "point", cd: 13, mana: 45, range: 800, radius: 500,
      desc: "布置 4 秒花树结界，每 0.5 秒缠绕敌人并造成 0.35 倍攻击伤害。第 2 秒引燃树界，追加 2 倍攻击及目标 1% 最大生命的伤害，生命部分上限 1 倍攻击。",
      cast: c => {
        c.fx(c.p, 500, "earth");
        c.repeat(8, 0.5, i => {
          c.fx(c.p, 500, i === 4 ? "fire" : "earth");
          for (const u of c.enemies(c.p, 500)) {
            c.buff(u, 0.55, { root: true }, "trees");
            c.hit(u, 0.35 * c.ad);
            if (i === 4 && c.alive(u)) c.hit(u, 2 * c.ad + Math.min(c.ad, u.GetMaxHealth() * 0.01));
          }
        });
      },
    },
    {
      icon: "invoker_chaos_meteor", mode: "point", cd: 13, mana: 55, range: 1000, radius: 500,
      desc: "召唤两颗陨石。首颗在 0.5 秒后落下，造成 3 倍攻击伤害并眩晕 2 秒。第二颗在 2.5 秒后落下，造成 4 倍攻击伤害并眩晕 3 秒。",
      cast: c => {
        c.later(0.5, () => {
          c.fx(c.p, 500, "earth");
          blast(c, c.p, 500, 3 * c.ad, 2);
        });
        c.later(2.5, () => {
          c.fx(c.p, 500, "fire");
          blast(c, c.p, 500, 4 * c.ad, 3);
        });
      },
    },
    {
      icon: "queenofpain_blink", mode: "point", cd: 9, mana: 30, range: 700, radius: 325, stats: { evasion: 37 },
      desc: "瞬移并造成 1 倍攻击伤害和 2 秒眩晕。常驻 37% 闪避，每击增加 10 攻击与攻速，最多 5 层。普攻有 20% 几率附加 2 倍伤害并恢复 15% 最大生命。",
      cast: c => {
        c.move(c.h, c.p);
        blast(c, c.p, 325, c.ad, 2);
        c.fx(c.p, 325, "dark");
      },
      hit: c => {
        c.s.cycle = Math.min(5, (active(c, "wheel") ? c.s.cycle : 0) + 1);
        c.s.wheel = c.now + 6;
        c.buff(c.h, 6, { speed: c.s.cycle * 10, attack: c.s.cycle * 10 }, "wheel");
        if (!c.chance(20)) return;
        c.hit(c.t, 2 * c.ad);
        c.heal(c.h, 0.15 * c.h.GetMaxHealth());
      },
    },
    {
      icon: "doom_bringer_doom", mode: "self", cd: 30, mana: 100,
      desc: "完全体维持 12 秒，增加 150 攻击、150 攻速和 60% 魔抗，每击附带 2 倍攻击伤害。被动每秒恢复最大生命 2%。",
      cast: c => {
        c.s.avatar = c.now + 12;
        c.buff(c.h, 12, { attack: 150, speed: 150, magicResist: 60 });
        c.fx(c.o, 400, "storm");
      },
      tick: c => { if (lost(c.h) > 0) c.heal(c.h, c.h.GetMaxHealth() * 0.02 * c.dt); },
      hit: c => { if (active(c, "avatar")) c.hit(c.t, 2 * c.ad); },
    },
  ],
};
