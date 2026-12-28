import type { Ctx, Kits, P, U } from "./types";
import type { Actor, Effect } from "../combat";
import type { Inventory } from "../items/state";
import type { Gear } from "../items/gear";

function total(c: Ctx): number {
  return c.h.GetStrength() + c.h.GetAgility() + c.h.GetIntellect(false);
}

// 只读服务端已经判定穿戴生效的装备，背包、被禁用和属性不足的双手武器均不算。
function twoHanded(c: Ctx): boolean {
  const bag = (c.h as U & { wtdBag?: Inventory }).wtdBag;
  return bag?.active.some(g => (g.bonus as Gear).slot === "双手") ?? false;
}

// 计时、命中次数和连招标记均随本局英雄实体保存。同职业队友各自计数。
function active(c: Ctx, key: string): boolean {
  return (c.s[key] ?? -1000) > c.now;
}

function pulse(c: Ctx, key: string, period: number): boolean {
  if (active(c, key)) return false;
  c.s[key] = c.now + period;
  return true;
}

function every(c: Ctx, key: string, count: number): boolean {
  c.s[key] = ((c.s[key] ?? 0) + 1) % count;
  return c.s[key] === 0;
}

function percent(c: Ctx, ratio: number): void {
  c.heal(c.h, c.h.GetMaxHealth() * ratio);
}

function major(u: U): boolean {
  return u.IsHero() || u.IsAncient() || u.IsBoss?.() === true;
}

// 首领和英雄按五分之一比例结算百分比伤害，另设战力上限。
function drain(c: Ctx, u: U, ratio: number, current = false): number {
  const raw = (current ? u.GetHealth() : u.GetMaxHealth()) * ratio;
  return c.hit(u, major(u) ? Math.min(raw / 5, c.ad * 4) : raw, "pure");
}

function cleave(c: Ctx, value: number, radius = 315): void {
  for (const u of c.enemies(c.p, radius)) {
    if (u !== c.t) c.hit(u, value, "physical");
  }
}

function slam(c: Ctx, p: P, radius: number, value: number, stun: number): void {
  c.fx(p, radius, "earth");
  for (const u of c.enemies(p, radius)) {
    c.buff(u, stun, { stun: true });
    c.hit(u, value, "physical");
  }
}

// 保留真实句柄，避免延时回调在实体编号复用后误杀新单位。
const minions = new WeakMap<U, U[]>();
function followers(c: Ctx): U[] {
  const living = (minions.get(c.h) ?? []).filter(u => u !== c.h && c.alive(u));
  minions.set(c.h, living);
  return living;
}

function consume(c: Ctx, u: U): void {
  if (u !== c.h && c.alive(u) && u.GetTeamNumber() === c.h.GetTeamNumber()) u.ForceKill(false);
}

function returnBlade(c: Ctx): void {
  const p = Vector(c.s.homeX, c.s.homeY, c.s.homeZ);
  c.s.returnAt = -1000;
  c.move(c.h, p);
  slam(c, c.pos(c.h), 320, 0, 2);
  c.mark("combo");
  c.a.EndCooldown();
  c.a.StartCooldown(11);
}

function endChant(c: Ctx): void {
  c.s.chantUntil = -1000;
  c.h.RemoveModifierByName("modifier_wtd_recast");
  c.a.EndCooldown();
  c.a.StartCooldown(30);
}

function releaseChant(c: Ctx, seconds: number): void {
  endChant(c);
  const p = c.pos(c.h);
  c.fx(p, 570, "fire");
  c.aoe(p, 570, (1 + seconds) * (0.7 * c.ad + 0.6 * c.sp));
  if (seconds >= 9) c.buff(c.h, 1.2, { stun: true });
}

// 锁链和灵敏突袭按英雄、目标两个实体分别计数，实体索引回收后不沿用旧层数。
const marks = new WeakMap<U, WeakMap<U, { chains: number; expires: number; arrows: number }>>();
function markOn(c: Ctx, u: U) {
  let targets = marks.get(c.h);
  if (!targets) {
    targets = new WeakMap();
    marks.set(c.h, targets);
  }
  let mark = targets.get(u);
  if (!mark) {
    mark = { chains: 0, expires: -1000, arrows: 0 };
    targets.set(u, mark);
  }
  return mark;
}

// 原图在每次 Q、W、R 施放时统一判定，所有目标共用该次的倍率。
// 按 20 个等概率结果划分为 7 / 5 / 3 / 5，分别对应三、四、五、一段。
function ea(c: Ctx): number {
  if (!c.job) return 1;
  const count = c.chance(35) ? 3 : c.chance(100 * 5 / 13) ? 4 : c.chance(37.5) ? 5 : 1;
  if (count > 1) {
    c.mark("job");
    c.repeat(count - 1, 0.09, i => c.fx(c.p, 100 + 55 * i, "light"));
  }
  return count;
}

function chains(c: Ctx, u: U, count: number, multiple = 1): void {
  if (!c.alive(u)) return;
  const mark = markOn(c, u);
  const now = GameRules.GetGameTime();
  mark.chains = Math.min(10, count + (mark.expires > now ? mark.chains : 0));
  mark.expires = now + 6;
  const loss = u.GetHealth() * mark.chains * 0.01 * multiple;
  u.SetHealth(Math.max(1, Math.ceil(u.GetHealth() - loss)));
  c.mark("combo");
  c.fx(c.pos(u), 110, "storm");
}

function windBlade(c: Ctx): void {
  const end = c.toward(c.o, c.p, 970);
  c.fx(c.toward(c.o, end, 480), 220, "storm");
  for (const u of c.line(c.o, end, 135)) c.hit(u, 6 * c.h.GetAgility());
}

export const kits: Kits = {
  // 天使
  E00D: [
    {
      mode: "self", cd: 16, mana: 10, icon: "templar_assassin_refraction",
      desc: "音频咆哮使音刃进阶。展开 9 秒，减伤 75%，普攻追加 1 倍敏捷的纯粹伤害。",
      cast: c => {
        c.s.blades = c.now + 9;
        c.buff(c.h, 9, { incoming: -75 });
        c.mark("combo");
      },
      hit: c => { if (active(c, "blades")) c.hit(c.t, c.h.GetAgility(), "pure"); },
    },
    {
      mode: "passive", icon: "phantom_assassin_blur",
      desc: "受击后加速 35% 持续 1 秒，15% 概率反击攻击者周围 375 范围，造成 1.5 倍敏捷伤害。间隔 0.5 秒。转职后移至敌后并留下分身。",
      hurt: c => {
        c.buff(c.h, 1, { move: 35 });
        if (c.chance(15) && pulse(c, "retort", 0.5)) {
          if (c.job && c.alive(c.t)) {
            const facing = c.t.GetForwardVector();
            c.move(c.h, Vector(c.p.x - facing.x * 105, c.p.y - facing.y * 105, c.p.z));
            const echo = c.clone(c.o, 8, 40);
            if (echo !== c.h && c.alive(echo)) {
              followers(c).push(echo);
              c.mark("job");
            }
          }
          c.fx(c.p, 375, "storm");
          c.aoe(c.p, 375, c.h.GetAgility() * 1.5);
        }
      },
    },
    {
      mode: "self", cd: 15, mana: 40, icon: "naga_siren_mirror_image",
      desc: "每 2 秒召唤一个继承 40% 攻击的分身，共 5 个。存活 8 秒的分身爆炸，对周围敌人造成 1 倍敏捷伤害并回复本体 10% 生命。",
      cast: c => {
        c.repeat(5, 2, i => {
          const p = c.pos(c.h);
          const unit = c.clone(c.toward(p, Vector(p.x + 1, p.y, p.z), 130, 72 * i), 8.2, 40);
          if (unit === c.h || !c.alive(unit)) return;
          followers(c).push(unit);
          c.later(8, () => {
            if (!c.alive(unit)) return;
            const at = c.pos(unit);
            c.fx(at, 290, "light");
            c.aoe(at, 290, c.h.GetAgility());
            percent(c, 0.1);
            consume(c, unit);
          });
        });
      },
    },
    {
      mode: "self", cd: 45, mana: 80, radius: 525, icon: "queenofpain_sonic_wave",
      desc: "消耗现有分身，连续 4 秒发出音波。每秒造成 1.5 倍敏捷伤害，每个分身额外增加 1 倍，并降低 30% 移速和 45 攻速。转职后保留分身。",
      cast: c => {
        const echoes = followers(c);
        if (!c.job) for (const unit of echoes) consume(c, unit);
        else if (echoes.length > 0) c.mark("job");
        c.repeat(4, 1, () => {
          const p = c.pos(c.h);
          c.fx(p, 525, "storm");
          for (const u of c.enemies(p, 525)) {
            c.buff(u, 1.3, { move: -30, speed: -45 });
            c.hit(u, c.h.GetAgility() * (1.5 + echoes.length));
          }
        });
      },
    },
  ],

  // 幽灵
  E00G: [
    {
      mode: "ally", range: 700, cd: 15, mana: 20, icon: "warlock_shadow_word",
      desc: "每秒为目标回复 0.2 倍法力上限的生命，持续 10 秒。",
      cast: c => {
        c.repeat(10, 1, () => {
          if (!c.alive(c.t)) return;
          c.fx(c.pos(c.t), 110, "heal");
          c.heal(c.t, c.sp * 0.2);
        });
      },
    },
    {
      mode: "self", radius: 600, cd: 20, mana: 40, icon: "witch_doctor_voodoo_restoration",
      desc: "能量雨为半径 600 内队友均分总计 10 倍法力上限的护盾，持续 8 秒。全部护盾消失时对周围敌人造成 2 倍法力上限伤害。",
      cast: c => {
        const team = c.allies(c.o, 600);
        let remaining = team.length;
        const burst = () => {
          if (remaining < 0 || !c.alive(c.h)) return;
          remaining = -1;
          const p = c.pos(c.h);
          c.fx(p, 600, "light");
          c.aoe(p, 600, 2 * c.sp);
        };
        c.fx(c.o, 600, "heal");
        for (const ally of team) {
          c.shield(ally, 8, (10 * c.sp) / team.length, () => {
            remaining--;
            if (remaining === 0) burst();
          });
        }
        // 持盾者阵亡时引擎不执行护盾到期回调，满 8 秒仍需结算一次。
        c.later(8, burst);
      },
    },
    {
      mode: "point", range: 800, radius: 600, cd: 25, mana: 80, icon: "luna_lucent_beam",
      desc: "布下持续 8 秒的月阵，阵内敌人承受伤害提高 100%。转职后幽灵本人的伤害加成升至 200%。",
      cast: c => {
        const apply = () => {
          for (const u of c.enemies(c.p, 600)) c.buff(u, 0.6, { incoming: 100 }, c.job ? "moon" : "moonBase");
        };
        c.fx(c.p, 600, "dark");
        apply();
        c.repeat(15, 0.5, i => {
          if (i % 4 === 0) c.fx(c.p, 600, "dark");
          apply();
        });
      },
    },
    {
      mode: "passive", radius: 490, icon: "necrolyte_heartstopper_aura", stats: { health: 350, regen: 15 },
      desc: "获得 350 生命和 15 点生命回复，转职后每秒额外回复 3% 最大生命。每秒对附近敌人造成生命回复速度 5 倍的伤害。满血时生命降至 80%。",
      tick: c => {
        if (!pulse(c, "ghost", 1)) return;
        if (c.job) {
          c.buff(c.h, 1.5, { regen: c.h.GetMaxHealth() * 0.03 }, "moonRegen");
          c.mark("job");
        }
        if (c.h.GetHealth() >= c.h.GetMaxHealth()) c.h.SetHealth(Math.max(1, Math.floor(c.h.GetMaxHealth() * 0.8)));
        c.aoe(c.o, 490, 5 * Math.max(0, c.h.GetHealthRegen()));
      },
    },
  ],

  // 无尽法师
  O00C: [
    {
      mode: "enemy", range: 660, radius: 300, cd: 9, mana: 15, icon: "shadow_shaman_shackles",
      desc: "禁锢目标 2.5 秒，对目标及其周围 300 内的敌人造成 2 倍法力上限伤害。",
      cast: c => {
        c.buff(c.t, 2.5, { root: true });
        c.fx(c.p, 300, "dark");
        c.aoe(c.p, 300, c.sp * 2);
      },
    },
    {
      mode: "passive", icon: "huskar_berserkers_blood",
      desc: "受到的伤害降低 25%，每秒恢复相当于法力上限 20% 的生命。",
      stats: { incoming: -25 },
      tick: c => { if (pulse(c, "water", 1)) c.heal(c.h, c.sp * 0.2); },
    },
    {
      mode: "self", radius: 420, cd: 1, mana: 0, icon: "pudge_rot",
      desc: "附近敌人多承受 30% 伤害。开关轮回，每秒消耗 0.5 倍法力上限的生命，造成 1 倍法力上限伤害。轮回击杀有 20% 概率永久增加 1 智力。",
      cast: c => {
        c.s.cycle = c.s.cycle === 1 ? 0 : 1;
        c.fx(c.o, 420, c.s.cycle === 1 ? "dark" : "light");
      },
      death: c => { c.s.cycle = 0; },
      tick: c => {
        const victims = c.enemies(c.o, 420);
        for (const u of victims) c.buff(u, 0.5, { incoming: 30 });
        if (victims.length > 0) c.mark("combo");
        if (c.s.cycle !== 1 || !pulse(c, "rotation", 1)) return;
        const cost = Math.ceil(c.sp * 0.5);
        if (c.h.GetHealth() <= cost) {
          c.s.cycle = 0;
          return;
        }
        c.h.SetHealth(c.h.GetHealth() - cost);
        c.fx(c.o, 420, "dark");
        for (const u of c.enemies(c.o, 420)) {
          c.hit(u, c.sp);
          if (!c.alive(u) && c.chance(20)) c.h.ModifyIntellect(1);
        }
      },
    },
    {
      mode: "self", radius: 560, cd: 60, jobCd: 16, mana: 90, icon: "enigma_black_hole",
      desc: "震晕周围敌人 3 秒，造成 4 倍法力上限伤害，自身获得等同法力上限的额外攻击力，持续 10 秒。转职后同时增加 150% 智力，冷却降至 16 秒。",
      cast: c => {
        c.fx(c.o, 560, "dark");
        for (const u of c.enemies(c.o, 560)) {
          c.buff(u, 3, { stun: true });
          c.hit(u, c.sp * 4);
        }
        c.buff(c.h, 10, { attack: c.sp, int: c.job ? 1.5 * c.h.GetIntellect(false) : 0 });
        if (c.job) {
          c.mark("job");
        }
      },
    },
  ],

  // 均衡者
  N016: [
    {
      mode: "passive", radius: 700, icon: "spectre_dispersion",
      desc: "折射受到的 25% 伤害。三属性相等时提高至 30%。抵挡量的 3 倍化为冲击波，折光的完全格挡也可触发。",
      block: c => {
        const value = c.amount * (c.s.mirror === 1 ? 1 : balanced(c) ? 0.30 : 0.25);
        c.s.mirror = 0;
        const half = c.h.GetMaxHealth() * 0.5;
        if (c.job && c.h.GetHealth() >= half && c.h.GetHealth() - c.amount + value < half) {
          c.buff(c.h, 4, { regen: c.h.GetMaxHealth() * 0.06 }, "scepter");
          c.fx(c.o, 220, "heal");
          c.mark("job");
        }
        // 脱离伤害过滤器后再反弹，反弹窗口内不再次折射。
        if (pulse(c, "bounce", 0.1)) c.later(0.03, () => {
          c.fx(c.o, 700, "light");
          c.aoe(c.o, 700, value * 3);
        });
        return value;
      },
    },
    {
      mode: "passive", icon: "templar_assassin_refraction",
      desc: "每攻击 3 次，完全折射下一次伤害。三属性相等时仅需 2 次。",
      hit: c => {
        if (every(c, "prism", balanced(c) ? 2 : 3)) {
          c.s.mirror = 1;
          c.fx(c.o, 155, "light");
        }
      },
    },
    {
      mode: "passive", icon: "skeleton_king_reincarnation",
      desc: "致命伤害有 50% 概率被抵消并恢复 50% 最大生命，三属性相等时概率为 75%。间隔 30 秒。",
      block: c => {
        if (c.amount < c.h.GetHealth() || active(c, "reprieve") || !c.chance(balanced(c) ? 75 : 50)) return 0;
        c.s.reprieve = c.now + 30;
        percent(c, 0.5);
        c.fx(c.o, 250, "heal");
        return c.amount;
      },
    },
    {
      mode: "passive", icon: "spectre_desolate",
      desc: "每次攻击附加 1 倍法力上限纯粹伤害。三属性相等时追加值提高至 1.5 倍。",
      hit: c => { c.hit(c.t, c.sp * (balanced(c) ? 1.5 : 1), "pure"); },
    },
  ],

  // 火焰战士
  N011: [
    {
      mode: "passive", radius: 450, icon: "ember_spirit_flame_guard",
      desc: "每 2 秒有 30% 概率灼烧周围敌人，造成 1.5 倍力量与敏捷之和的伤害。转职后成功格挡也会触发。",
      tick: c => { if (pulse(c, "embers", 2) && c.chance(30)) scorch(c); },
    },
    {
      mode: "point", range: 800, radius: 400, cd: 12, jobCd: 6, mana: 25, icon: "ember_spirit_sleight_of_fist",
      desc: "闪击圈内敌人，每击追加 3 倍力量与敏捷之和的伤害。转职后半径 550，冷却 6 秒，攻击再提升 6 倍力敏之和，无视护甲并分裂 200%。常驻 20 攻速，普攻有 20% 概率追加一击。",
      stats: { speed: 20 },
      cast: c => {
        const targets = c.enemies(c.p, c.job ? 550 : 400);
        const power = c.h.GetStrength() + c.h.GetAgility();
        if (c.job) {
          c.mark("job");
        }
        c.buff(c.h, 0.07 * (targets.length + 1), { invulnerable: true, disarm: true });
        for (const [i, u] of targets.entries()) c.later(0.07 * (i + 1), () => {
          if (!c.alive(u)) return;
          c.move(c.h, c.pos(u));
          c.fx(c.pos(u), 135, "fire");
          const strike = c.ad + (c.job ? 6 * power : 0);
          const at = c.pos(u);
          c.hit(u, strike + 3 * power, c.job ? "pure" : "physical");
          if (c.job) for (const other of c.enemies(at, 350)) {
            if (other !== u) c.hit(other, 2 * strike, "physical");
          }
        });
        c.later(0.07 * (targets.length + 1), () => c.move(c.h, c.o));
      },
      hit: c => {
        if (!c.chance(20)) return;
        c.hit(c.t, c.ad, "physical");
        c.mark("combo");
      },
    },
    {
      mode: "passive", icon: "axe_counter_helix",
      desc: "储存最近一次受击伤害，下一击将其奉还。连续受击 7 次未还手则触发灰烬。",
      hurt: c => {
        c.s.stored = c.amount;
        if (every(c, "drums", 7)) scorch(c);
      },
      hit: c => {
        if ((c.s.stored ?? 0) > 0) c.hit(c.t, c.s.stored, "physical");
        c.s.stored = 0;
        c.s.drums = 0;
      },
    },
    {
      mode: "passive", icon: "tidehunter_kraken_shell",
      desc: "有 20% 概率完全格挡一次来袭伤害，击晕伤害来源 1 秒。",
      block: c => {
        if (!c.chance(20)) return 0;
        if (c.t !== c.h && c.alive(c.t)) c.buff(c.t, 1, { stun: true });
        // 抵挡结算完成后释放，防止在伤害过滤器中递归。
        if (c.job) c.later(0.03, () => { scorch(c); c.mark("job"); });
        return c.amount;
      },
    },
  ],

  // 守护者
  N017: [
    {
      mode: "passive", radius: 775, icon: "beastmaster_inner_beast",
      desc: "半径 775 内的友方英雄增加 10% 移速和 20 攻速。自身额外获得 20 攻速。",
      tick: c => {
        for (const u of c.allies(c.o, 775)) {
          c.buff(u, 0.6, { move: 10, speed: u === c.h ? 40 : 20 });
          if (u === c.h) c.mark("combo");
        }
      },
    },
    {
      mode: "passive", radius: 775, icon: "death_prophet_spirit_siphon",
      desc: "半径 775 内友方英雄增加 15% 移速，每秒回复 1% 最大生命。",
      tick: c => {
        for (const u of c.allies(c.o, 775)) c.buff(u, 0.6, { move: 15, regen: u.GetMaxHealth() * 0.01 });
      },
    },
    {
      mode: "passive", radius: 775, icon: "centaur_return",
      desc: "半径 775 内友军遭受普攻时，对攻击者反击 0.5 倍力量的伤害。自身反击翻倍。转职后半径 1000，护甲增加 50，受击可叠加 15% 荆棘伤害 3 秒，被敌方英雄攻击另加 50 护甲。",
      tick: c => {
        if (!c.job) return;
        for (const u of c.allies(c.o, 1000)) {
          c.buff(u, 0.6, { armor: 50 }, "guardian");
          c.mark("job");
        }
      },
      nearbyAttack: (c, attacker) => {
        const u = c.t;
        if (!c.alive(u) || !c.alive(attacker) || attacker.GetTeamNumber() === c.h.GetTeamNumber() ||
            u.GetTeamNumber() !== c.h.GetTeamNumber() || !u.IsRealHero() || u.IsIllusion() ||
            c.dist(c.o, c.pos(u)) > (c.job ? 1000 : 775)) return;
        const key = "thorns" + u.GetEntityIndex();
        if (c.job) {
          c.s[key] = (c.s[key] ?? 0) + 1;
          c.later(3, () => { c.s[key] = Math.max(0, c.s[key] - 1); });
          if (attacker.IsHero()) c.buff(u, 3, { armor: 50 }, "guardianHero");
        }
        c.fx(c.pos(u), 160, "earth");
        c.hit(attacker, c.h.GetStrength() * (u === c.h ? 1 : 0.5) * (1 + 0.15 * (c.s[key] ?? 0)), "physical");
      },
    },
    {
      mode: "passive", radius: 775, icon: "vengefulspirit_command_aura",
      desc: "提升半径 775 内队友的攻击力，数值为守护者基础攻击力的 75%。",
      tick: c => {
        const value = (c.h.GetBaseDamageMin() + c.h.GetBaseDamageMax()) * 0.375;
        for (const u of c.allies(c.o, 775)) c.buff(u, 0.6, { attack: value });
      },
    },
  ],

  // 拳师
  N01B: [
    {
      mode: "passive", icon: "juggernaut_blade_dance",
      desc: "攻击时分别有 20% 概率打出 2.2 倍暴击和附加等级 ×（6 + 3 × 转数）的纯粹伤害。",
      hit: c => {
        const crit = fist(c), tiger = fist(c);
        if (crit) c.hit(c.t, 1.2 * c.ad, "physical");
        if (tiger && c.alive(c.t)) {
          c.hit(c.t, (6 + 3 * c.rebirth) * c.h.GetLevel(), "pure");
          if (c.rebirth > 0) c.mark("rebirth");
        }
        if (crit || tiger) c.mark("combo");
      },
    },
    {
      mode: "passive", icon: "sven_great_cleave",
      desc: "攻击时分别有 20% 概率造成 100% 分裂伤害和附加 2 倍攻击力伤害。",
      hit: c => {
        if (fist(c)) cleave(c, c.ad);
        if (fist(c)) c.hit(c.t, 2 * c.ad, "physical");
      },
    },
    {
      mode: "passive", icon: "tusk_walrus_punch",
      desc: "攻击时分别有 20% 概率追加两拳，或使目标降低自身等级点护甲、40 攻速和 30% 移速 2 秒。转职后减甲时还会叠加目标最大生命 2% 的攻击力，持续 2 秒。",
      hit: c => {
        if (fist(c) && c.alive(c.t)) {
          c.buff(c.t, 2, { armor: -c.h.GetLevel(), speed: -40, move: -30 });
          if (c.job) {
            c.buff(c.h, 2, { attack: c.t.GetMaxHealth() * 0.02 }, DoUniqueString("fist"));
            c.fx(c.p, 125, "light");
            c.mark("job");
          }
        }
        if (fist(c)) c.hit(c.t, 2 * c.ad, "physical");
      },
    },
    {
      mode: "self", cd: 35, mana: 50, icon: "ursa_overpower",
      desc: "持续 9 秒，获得 500 攻速和 100% 普攻吸血，三门拳法的每次触发概率提高到 50%。",
      cast: c => {
        c.s.faith = c.now + 9;
        c.buff(c.h, 9, { speed: 500 });
      },
      hit: c => { if (active(c, "faith")) c.heal(c.h, c.amount); },
    },
  ],

  // 灵魂猎手
  E00H: [
    {
      mode: "self", cd: 13, mana: 10, icon: "windrunner_windrun",
      desc: "主动获得 100% 闪避 3 秒。普攻始终附带 20% 吸血。",
      cast: c => c.buff(c.h, 3, { evasion: 100 }),
      hit: c => { c.heal(c.h, c.amount * 0.2); c.mark("combo"); },
    },
    {
      mode: "passive", icon: "slark_essence_shift",
      desc: "普攻每次叠加一层 15% 攻击力的附伤，第 10 层伤害结算后清空并沉默目标 1 秒。",
      hit: c => {
        const n = (c.s.calm ?? 0) + 1;
        c.s.calm = n % 10;
        if (n === 10) c.buff(c.t, 1, { silence: true });
        c.hit(c.t, n * 0.15 * c.ad, "physical");
      },
    },
    {
      mode: "passive", icon: "faceless_void_time_lock",
      desc: "普攻命中后，对目标追加 70% 攻击力的物理伤害。",
      hit: c => { c.hit(c.t, 0.7 * c.ad, "physical"); },
    },
    {
      mode: "enemy", range: 520, cd: 30, mana: 0, icon: "terrorblade_sunder",
      desc: "抽取目标 37% 当前生命，按抽取量的 1/15 增加力量，持续 11 秒。转职后同时增加等量敏捷。",
      cast: c => {
        const stolen = c.t.GetHealth() * 0.37;
        const bonus = Math.floor(stolen / 15);
        c.hit(c.t, stolen);
        c.buff(c.h, 11, { str: bonus, agi: c.job ? bonus : 0 });
        if (c.job) c.mark("job");
      },
    },
  ],

  // 狼王
  U00L: [
    {
      mode: "enemy", cd: 13, mana: 10, range: 650, icon: "ursa_earthshock",
      desc: "扑向目标并压制 2.5 秒，两次爪击各造成 1.5 倍攻击力伤害并回复实伤的 30%。",
      cast: c => {
        c.move(c.h, c.p);
        c.buff(c.t, 2.5, { stun: true });
        c.repeat(2, 0.2, () => {
          if (c.alive(c.t)) c.heal(c.h, 0.3 * c.hit(c.t, 1.5 * c.ad, "physical"));
        });
      },
    },
    {
      mode: "passive", icon: "lycan_feral_impulse",
      desc: "从 1 阶开始，三属性最低值每满 100 再进化一阶，最多 5 阶。每阶增加 20 全属性、7% 分裂和 5% 吸血。",
      growth: wolfStage,
      tick: wolfStage,
      hit: c => {
        const n = c.s.wolfStage ?? 1;
        cleave(c, 0.07 * n * c.ad);
        c.heal(c.h, 0.05 * n * c.amount);
      },
    },
    {
      mode: "passive", icon: "life_stealer_feast",
      desc: "每击撕裂目标，附加 44% 攻击力和英雄等级 3 倍的纯粹伤害。",
      hit: c => { c.hit(c.t, 0.44 * c.ad + 3 * c.h.GetLevel(), "pure"); },
    },
    {
      mode: "self", cd: 120, jobCd: 35, mana: 50, icon: "lycan_shapeshift",
      desc: "化身狼神 20 秒，增加 1000 护甲，无视闪避，50% 概率造成 2.75 倍暴击，10% 概率无视护甲。转职后分别为 100% 和 30%，冷却 35 秒。平时击杀也有 5% 概率永久获得 1 力量。",
      cast: c => {
        c.s.wolf = c.now + 20;
        c.buff(c.h, 20, { armor: 1000, cannotMiss: true });
        if (c.job) { c.mark("job"); }
      },
      attackStart: c => {
        if (active(c, "wolf") && c.chance(c.job ? 30 : 10)) c.pierce();
      },
      hit: c => {
        if (active(c, "wolf") && (c.job || c.chance(50))) c.hit(c.t, c.ad * 1.75, "physical");
      },
      kill: c => { if (c.chance(5)) { c.h.ModifyStrength(1); c.mark("combo", 2); c.fx(c.o, 135, "blood"); } },
    },
  ],

  // 愤怒之矛
  H013: [
    {
      growth: c => {
        if (!c.job) return;
        // 朗基努斯之枪的五项数值在转职结算时统一授予。
        c.mark("job");
        if (c.perm.spearAwakened !== 1) {
          c.perm.spearAwakened = 1;
          c.fx(c.o, 245, "storm");
        }
      },
      mode: "enemy", range: 725, cd: 11, mana: 11, icon: "chaos_knight_reality_rift",
      desc: "将双方拉至连线上的随机位置，增加 100 攻速 4 秒。强敌不会被拉动。",
      cast: c => {
        const p = major(c.t) ? c.p : c.toward(c.o, c.p, c.dist(c.o, c.p) * RandomFloat(0.25, 0.85));
        if (!major(c.t)) c.move(c.t, p);
        c.move(c.h, c.toward(p, c.o, 85));
        c.buff(c.h, 4, { speed: 100 });
        c.s.victim = c.t.GetEntityIndex();
        c.s.fury = 2;
        c.s.furyUntil = c.now + 6;
        c.s.bash = c.now + 6;
      },
    },
    {
      mode: "passive", icon: "slardar_bash",
      desc: "普攻有 15% 基础概率击晕目标 0.7 秒并追加 1.65 倍攻击力物理伤害。",
      hit: c => {
        if (!active(c, "bash") && !c.chance(20)) return;
        c.s.bash = -1000;
        c.buff(c.t, 0.7, { stun: true });
        c.hit(c.t, 1.65 * c.ad, "physical");
      },
    },
    {
      mode: "passive", icon: "ursa_fury_swipes",
      desc: "连续攻击同一敌人，每层怒击增加 0.3 倍攻击力伤害，最多 12 层。换目标或停手 6 秒重置。",
      hit: c => {
        const id = c.t.GetEntityIndex();
        if (id !== c.s.victim || !active(c, "furyUntil")) c.s.fury = 0;
        if ((c.s.fury ?? 0) > 0) c.hit(c.t, c.s.fury * c.ad * 0.3, "physical");
        c.s.fury = Math.min(12, (c.s.fury ?? 0) + 1);
        c.s.victim = id;
        c.s.furyUntil = c.now + 6;
      },
    },
    {
      mode: "passive", icon: "huskar_burning_spear",
      desc: "猛击概率额外提高 5%。突袭预叠 2 层怒击且 6 秒内下次必定猛击。目标每损失 1% 生命，追加 1.66% 攻击力伤害。",
      hit: c => { c.hit(c.t, c.ad * 1.66 * (1 - c.t.GetHealthPercent() / 100), "physical"); },
    },
  ],

  // 白蛇仙人
  H015: [
    {
      mode: "point", range: 550, cd: 25, mana: 10, icon: "shadow_shaman_mass_serpent_ward",
      desc: "通灵白蛇 60 秒，生命为自身的 2 倍。攻击为敏捷的 80%，每转再加 24 个百分点，最后受自然恢复强化 20%。护甲和攻速均按 20% 敏捷计算。",
      cast: c => {
        const agi = c.h.GetAgility();
        const snake = c.summon(c.p, 60, agi * (0.8 + 0.24 * c.rebirth) * 1.2, c.h.GetMaxHealth() * 2, "snake");
        if (snake !== c.h && c.alive(snake)) {
          c.buff(snake, 60, { armor: agi * 0.2, speed: agi * 0.2 });
          c.mark("combo");
          if (c.rebirth > 0) c.mark("rebirth");
        }
      },
    },
    {
      mode: "enemy", range: 650, cd: 12, mana: 25, icon: "keeper_of_the_light_blinding_light",
      desc: "白光贯穿目标，击晕 3 秒，造成 5 倍敏捷的魔法伤害，受自然恢复强化 20%。转职后另附目标最大生命的 15%。",
      cast: c => {
        c.fx(c.p, 175, "light");
        c.buff(c.t, 3, { stun: true });
        c.hit(c.t, 6 * c.h.GetAgility() + (c.job ? 0.15 * c.t.GetMaxHealth() : 0));
        if (c.job) c.mark("job");
      },
    },
    {
      mode: "passive", icon: "enchantress_natures_attendants",
      desc: "全属性增加 40 点，前五转每转再加 20。白蛇攻击和白激伤害提高 20%。每秒回复 1% 最大生命，转职后升至 3% 并为 1200 内队友每秒回复 1%。",
      growth: c => {
        const v = 40 + 20 * Math.min(5, c.rebirth);
        c.buff(c.h, -1, { str: v, agi: v, int: v }, "nature");
        if (c.rebirth > 0) c.mark("rebirth", 2);
      },
      tick: c => {
        if (!pulse(c, "natural", 1)) return;
        percent(c, c.job ? 0.03 : 0.01);
        if (c.job) for (const u of c.allies(c.o, 1200)) {
          if (u !== c.h) c.heal(u, 0.01 * u.GetMaxHealth());
        }
      },
    },
    {
      mode: "self", cd: 25, mana: 60, icon: "life_stealer_rage",
      desc: "15 秒内攻击附带 100% 吸血，追加目标 4% 最大生命伤害，有 20% 概率打出 5 倍暴击。转职后增加 999 护甲，30% 概率打出 7 倍暴击。强敌受到的百分比伤害衰减。",
      cast: c => {
        c.s.sage = c.now + 15;
        c.fx(c.o, 220, "heal");
        if (c.job) { c.buff(c.h, 15, { armor: 999 }); c.mark("job"); }
      },
      hit: c => {
        if (!active(c, "sage")) return;
        c.heal(c.h, c.amount + (c.chance(c.job ? 30 : 20) ? c.hit(c.t, c.ad * (c.job ? 6 : 4), "physical") : 0));
        if (c.alive(c.t)) drain(c, c.t, 0.04);
      },
    },
  ],

  // 萝莉
  O00E: [
    {
      mode: "passive", icon: "legion_commander_moment_of_courage",
      desc: "每级增加 2 力量，最多增加 200。初始吸血 15%，每 25 级提高 5%，上限 30%。",
      tick: c => {
        const level = c.h.GetLevel();
        if (c.s.discipline === level) return;
        c.s.discipline = level;
        c.buff(c.h, -1, { str: Math.min(200, 2 * level) }, "discipline");
      },
      hit: c => {
        c.heal(c.h, c.amount * Math.min(0.3, 0.15 + 0.05 * Math.floor(c.h.GetLevel() / 25)));
        c.mark("combo");
      },
    },
    {
      mode: "self", cd: 50, mana: 30, icon: "death_prophet_exorcism",
      desc: "召唤 5 个剑魂持续 30 秒，各继承 20% 三属性之和的攻击力和 25% 最大生命。转职后剑魂普攻有 20% 概率眩晕 1 秒。",
      cast: c => {
        for (let i = 0; i < 5; i++) {
          const p = c.toward(c.o, Vector(c.o.x + 1, c.o.y, c.o.z), 175, 72 * i);
          const spirit = c.summon(p, 30, total(c) * 0.2, c.h.GetMaxHealth() * 0.25, "spirit");
          if (spirit !== c.h && c.alive(spirit)) followers(c).push(spirit);
        }
      },
      summonHit: (c, pet) => {
        if (!c.job || !followers(c).includes(pet) || !c.chance(20)) return;
        c.buff(c.t, 1, { stun: true });
        c.fx(c.p, 110, "fire");
        c.mark("job");
      },
    },
    {
      mode: "passive", icon: "spirit_breaker_greater_bash",
      desc: "攻击有 15% 概率击晕目标 1 秒，并恢复自身 15% 最大生命。",
      hit: c => {
        if (!c.chance(15)) return;
        c.buff(c.t, 1, { stun: true });
        percent(c, 0.15);
      },
    },
    {
      mode: "point", range: 720, radius: 210, cd: 15, mana: 100, icon: "lina_dragon_slave",
      desc: "向前喷火造成 3.5 倍全属性伤害，额外吸取敌人 10% 最大生命，每转再加 3 个百分点。吸取量的 1/8 转为 7.5 秒攻击力。转职后眩晕 2 秒。",
      cast: c => {
        let gain = 0;
        c.fx(c.toward(c.o, c.p, 365), 350, "fire");
        for (const u of c.line(c.o, c.toward(c.o, c.p, 720), 210)) {
          const absorbed = u.GetMaxHealth() * (0.1 + 0.03 * c.rebirth);
          if (c.job) { c.buff(u, 2, { stun: true }); c.mark("job"); }
          c.hit(u, total(c) * 3.5 + absorbed);
          gain += absorbed;
        }
        if (gain > 0) {
          c.buff(c.h, 7.5, { attack: Math.floor(gain / 8) });
          if (c.rebirth > 0) c.mark("rebirth");
        }
      },
    },
  ],

  // Saber
  E00Z: [
    {
      mode: "point", range: 775, radius: 320, cd: 11, mana: 10, icon: "void_spirit_astral_step",
      desc: "闪至目标区域，造成 3.3 倍敏捷伤害并眩晕 1 秒。5 秒后或再次施放时回到原地，眩晕周围敌人 2 秒。第二次施放仍需法力，施放后立即退回。",
      cast: c => {
        if ((c.s.returnAt ?? -1000) > -1000) {
          c.a.RefundManaCost();
          returnBlade(c);
          return;
        }
        c.s.homeX = c.o.x;
        c.s.homeY = c.o.y;
        c.s.homeZ = c.o.z;
        c.s.returnAt = c.now + 5;
        const stamp = c.s.returnAt;
        c.move(c.h, c.p);
        slam(c, c.pos(c.h), 320, c.h.GetAgility() * 3.3, 1);
        c.a.EndCooldown();
        c.a.StartCooldown(0.35);
        c.later(5, () => { if (stamp === c.s.returnAt) returnBlade(c); });
      },
      death: c => {
        if ((c.s.returnAt ?? -1000) > -1000) {
          c.s.returnAt = -1000;
          c.a.EndCooldown();
          c.a.StartCooldown(11);
        }
      },
    },
    {
      mode: "self", cd: 15, jobCd: 7, mana: 25, radius: 400, icon: "sven_great_cleave",
      desc: "开启 7 秒蓝光横扫，每次普攻对周围 400 范围造成 65% 敏捷的物理伤害并短暂打断。转职后半径 500，眩晕 0.2 秒，冷却 7 秒。",
      cast: c => {
        c.s.sweep = c.now + 7;
        c.fx(c.o, c.job ? 500 : 400, "ice");
        if (c.job) { c.mark("job"); }
      },
      hit: c => {
        if (!active(c, "sweep")) return;
        slam(c, c.o, c.job ? 500 : 400, c.h.GetAgility() * 0.65, c.job ? 0.2 : 0.01);
        c.mark("combo", 2);
      },
    },
    {
      mode: "passive", icon: "legion_commander_press_the_attack",
      desc: "受击时有 40% 概率回复 3% 最大生命并获得莲华。每层增加 10% 敏捷及敏捷 2% 的护甲，独立持续 7 秒，最多 5 层。转职后上限 15 层，满层增加 40% 吸血。",
      hurt: c => {
        if (!c.chance(40)) return;
        percent(c, 0.03);
        if ((c.s.petals ?? 0) >= (c.job ? 15 : 5)) return;
        const base = Math.max(0, c.h.GetAgility() - (c.s.petalAgi ?? 0));
        const agi = Math.floor(base * 0.1);
        c.s.petals = (c.s.petals ?? 0) + 1;
        c.s.petalAgi = (c.s.petalAgi ?? 0) + agi;
        c.buff(c.h, 7, { agi, armor: base * 0.02 }, DoUniqueString("lotus"));
        c.later(7, () => { c.s.petals--; c.s.petalAgi -= agi; });
      },
      hit: c => {
        if (c.job && (c.s.petals ?? 0) >= 15) c.heal(c.h, c.amount * 0.4);
      },
    },
    {
      mode: "self", cd: 45, mana: 50, icon: "juggernaut_omni_slash",
      desc: "开启华舞 15 秒，增加 100 攻速。每击额外造成 1 倍攻击力及目标 3% 最大生命伤害，并回复等额生命。强敌百分比效果衰减。",
      cast: c => {
        c.s.waltz = c.now + 15;
        c.buff(c.h, 15, { speed: 100 });
      },
      hit: c => {
        if (!active(c, "waltz")) return;
        const stolen = drain(c, c.t, 0.03);
        c.heal(c.h, stolen + c.hit(c.t, c.ad, "physical"));
      },
    },
  ],

  // 骏德神教教主
  O00F: [
    {
      mode: "enemy", range: 590, cd: 15, mana: 20, icon: "chen_holy_persuasion",
      desc: "招募最大生命不高于自身的普通小兵为教徒，持续 60 秒。上限 2 名，每两转增加 1 名，转职后解除血量限制。不能招募则造成 3 倍力量与 6 倍智力伤害并眩晕 2.5 秒。",
      cast: c => {
        const team = followers(c);
        const limit = 2 + Math.floor(c.rebirth / 2);
        if (!major(c.t) && !c.t.IsIllusion() && c.t.IsCreep() && (c.job || c.t.GetMaxHealth() <= c.h.GetMaxHealth()) && team.length < limit) {
          // 用定时随从替换敌方小兵，避免第三方 AI 和复活逻辑继续控制玩家随从。
          const unit = c.summon(c.p, 60, c.t.GetAverageTrueAttackDamage(c.h), c.t.GetMaxHealth(), "treant");
          if (unit !== c.h && c.alive(unit)) {
            c.t.Kill(c.a, c.h);
            c.buff(unit, 60, { speed: Math.min(100, c.h.GetAgility() / 2) });
            team.push(unit);
            if (limit > 2) c.mark("rebirth");
            if (c.job) c.mark("job");
            return;
          }
        }
        c.buff(c.t, 2.5, { stun: true });
        c.hit(c.t, 3 * c.h.GetStrength() + 6 * c.h.GetIntellect(false));
      },
    },
    {
      mode: "self", cd: 20, mana: 40, icon: "chen_divine_favor",
      desc: "消耗每名教徒 20% 当前生命，每名令教主每秒恢复 3% 最大生命，持续 5 秒。被动使教主及教徒的攻击附加 2 倍教主智力的物理伤害。",
      cast: c => {
        const team = followers(c);
        for (const u of team) u.SetHealth(Math.max(1, Math.floor(u.GetHealth() * 0.8)));
        if (team.length === 0) {
          c.a.EndCooldown();
          c.a.RefundManaCost();
        } else c.buff(c.h, 5, { regen: team.length * 0.03 * c.h.GetMaxHealth() });
      },
      hit: c => { c.hit(c.t, 2 * c.h.GetIntellect(false), "physical"); c.mark("combo"); },
      summonHit: (c, pet) => {
        if (!followers(c).includes(pet)) return;
        c.hit(c.t, 2 * c.h.GetIntellect(false), "physical");
        c.mark("combo");
      },
    },
    {
      mode: "self", cd: 15, mana: 80, radius: 455, icon: "techies_suicide",
      desc: "引爆所有教徒，每个对附近 455 范围造成 3 倍力量与 6 倍智力伤害并永久提升教主 50 生命上限。转职后保留教徒。",
      cast: c => {
        const team = followers(c);
        if (team.length === 0) {
          c.a.EndCooldown();
          c.a.RefundManaCost();
        }
        for (const u of team) {
          const p = c.pos(u);
          c.fx(p, 455, "blood");
          c.aoe(p, 455, 3 * c.h.GetStrength() + 6 * c.h.GetIntellect(false));
          if (!c.job) consume(c, u);
          else c.mark("job");
          c.s.devotion = (c.s.devotion ?? 0) + 50;
        }
      },
      tick: c => { if ((c.s.devotion ?? 0) > 0) c.buff(c.h, 0.6, { health: c.s.devotion }); },
    },
    {
      mode: "self", cd: 30, mana: 160, radius: 570, icon: "axe_berserkers_call",
      desc: "嘲讽周围敌人并蓄力，再次施放免费引爆。基础伤害为 0.7 倍攻击加 0.6 倍法力上限，每秒增加一份，最多蓄力 9 秒，蓄满后自身眩晕 1.2 秒。",
      cast: c => {
        if ((c.s.chantUntil ?? -1000) > -1000) {
          releaseChant(c, Math.min(9, 9 - (c.s.chantUntil - c.now)));
          return;
        }
        c.s.chantUntil = c.now + 9;
        const stamp = c.s.chantUntil;
        // 为末次计时回调预留一帧以上的时间，避免引爆瞬间再次扣蓝。
        c.h.AddNewModifier(c.h, c.a, "modifier_wtd_recast", { duration: 9.5 });
        c.a.EndCooldown();
        c.a.StartCooldown(0.5);
        c.repeat(9, 1, i => {
          if (stamp !== c.s.chantUntil) return;
          if (i === 9) releaseChant(c, i);
          else c.fx(c.pos(c.h), 150 + 40 * i, "earth");
        });
      },
      tick: c => {
        if (!active(c, "chantUntil")) return;
        for (const u of c.enemies(c.o, 570)) {
          if (!major(u)) {
            c.buff(u, 0.4, { taunt: true });
            u.SetAggroTarget(c.h);
          }
        }
      },
      death: c => {
        if ((c.s.chantUntil ?? -1000) > -1000) endChant(c);
      },
    },
  ],

  // 酒鬼
  N01C: [
    {
      mode: "passive", icon: "brewmaster_thunder_clap",
      desc: "清醒时 75% 概率格挡等于攻击力的伤害。醉酒后改为每击追加 80% 攻击力的物理伤害。",
      block: c => c.s.drunk !== 1 && c.chance(75) ? Math.min(c.amount, c.ad) : 0,
      hit: c => { if (c.s.drunk === 1) c.hit(c.t, c.ad * 0.8, "physical"); },
    },
    {
      mode: "passive", icon: "brewmaster_drunken_brawler",
      desc: "清醒时获得 35% 闪避。醉酒时改为 35% 概率双倍暴击。",
      tick: c => c.buff(c.h, 0.5, { evasion: c.s.drunk === 1 ? 0 : 35 }),
      hit: c => { if (c.s.drunk === 1 && c.chance(35)) c.hit(c.t, c.ad, "physical"); },
    },
    {
      mode: "passive", icon: "brewmaster_cinder_brew",
      desc: "清醒时提升 10 加自身等级的护甲。醉酒时每次普攻有 20% 概率补上一击无视护甲的纯粹伤害。",
      tick: c => c.buff(c.h, 0.5, { armor: c.s.drunk === 1 ? 0 : 10 + c.h.GetLevel() }),
      hit: c => { if (c.s.drunk === 1 && c.chance(20)) c.hit(c.t, c.ad, "pure"); },
    },
    {
      mode: "self", cd: 13, jobCd: 3, mana: 0, icon: "brewmaster_primal_split",
      desc: "切换醉酒与清醒姿态，同步转换前三招。醉酒瞬间额外提升 900% 基础攻击力 3 秒，醒酒瞬间增加 9999 护甲 3 秒。转职后冷却 3 秒。",
      cast: c => {
        c.s.drunk = c.s.drunk === 1 ? 0 : 1;
        c.fx(c.o, 280, c.s.drunk === 1 ? "fire" : "ice");
        c.buff(c.h, 3, c.s.drunk === 1 ? { attack: 4.5 * (c.h.GetBaseDamageMin() + c.h.GetBaseDamageMax()) } : { armor: 9999 });
        if (c.job) { c.mark("job"); }
      },
    },
  ],

  // 雷使者
  E00O: [
    {
      mode: "point", range: 810, radius: 355, cd: 9, mana: 15, icon: "zuus_lightning_bolt",
      desc: "连续降下 4 道雷炎，间隔 0.25 秒，每道造成 1.15 倍攻击力的魔法伤害。",
      cast: c => c.repeat(4, 0.25, () => { c.fx(c.p, 355, "storm"); c.aoe(c.p, 355, c.ad * 1.15); }),
    },
    {
      mode: "passive", radius: 280, icon: "zuus_arc_lightning",
      desc: "普攻有 20% 概率眩晕目标 0.35 秒并吸取目标 3% 最大生命，对其周围造成 1 倍敏捷伤害。转职后每 100 敏捷提高 5 个百分点，上限 75%。",
      hit: c => {
        const chance = c.job ? Math.min(75, 20 + 5 * Math.floor(c.h.GetAgility() / 100)) : 20;
        if (!c.chance(chance)) return;
        c.buff(c.t, 0.35, { stun: true });
        const value = c.t.GetMaxHealth() * 0.03;
        c.hit(c.t, value);
        c.heal(c.h, value);
        c.fx(c.p, 280, "storm");
        c.aoe(c.p, 280, c.h.GetAgility());
        if (c.job) c.mark("job");
      },
    },
    {
      mode: "ally", range: 660, cd: 17, mana: 45, icon: "razor_plasma_field",
      desc: "为友军施加 11 秒的雷盾，提高相当于自身敏捷 60% 的护甲。自身始终有 20% 概率格挡来袭伤害的一半。",
      cast: c => { c.buff(c.t, 11, { armor: 0.6 * c.h.GetAgility() }); c.fx(c.p, 180, "storm"); },
      block: c => {
        if (!c.chance(20)) return 0;
        c.mark("combo");
        return c.amount * 0.5;
      },
    },
    {
      mode: "enemy", range: 875, radius: 500, cd: 25, jobCd: 1, mana: 50, icon: "storm_spirit_ball_lightning",
      desc: "闪至目标身旁，打击半径 500 内敌人。伤害为英雄等级 × 范围敌人数 × 20% 基础力量。转职后冷却 1 秒。",
      cast: c => {
        c.move(c.h, c.p);
        const targets = c.enemies(c.pos(c.h), 500);
        const power = c.h.GetLevel() * targets.length * 0.2 * c.h.GetBaseStrength();
        for (const u of targets) { c.fx(c.pos(u), 160, "storm"); c.hit(u, power); }
        if (c.job) { c.mark("job"); }
      },
    },
  ],

  // 迅捷斥候
  N01D: [
    {
      mode: "enemy", range: 730, cd: 9, mana: 20, icon: "hoodwink_acorn_shot",
      desc: "吹箭造成 2 倍法力上限伤害并使目标 2.5 秒内的普攻落空。",
      cast: c => { c.buff(c.t, 2.5, { miss: 100 }); c.hit(c.t, 2 * c.sp); },
    },
    {
      mode: "point", range: 830, radius: 340, cd: 11, jobCd: 1, mana: 40, icon: "techies_sticky_bomb",
      desc: "投出一枚定时蘑菇，2 秒后对周围敌人造成 4 倍法力上限伤害。转职后冷却 1 秒。",
      cast: c => {
        if (c.job) { c.mark("job"); }
        const unit = c.summon(c.p, 2, 0, 100, "ward");
        if (unit !== c.h) c.buff(unit, 2, { disarm: true, root: true });
        c.fx(c.p, 340, "earth");
        c.later(2, () => { c.fx(c.p, 340, "fire"); c.aoe(c.p, 340, c.sp * 4); });
      },
    },
    {
      mode: "self", radius: 240, cd: 10, jobCd: 5, mana: 70, icon: "venomancer_plague_ward",
      desc: "召唤 3 个自爆蘑菇助战 20 秒。发现 140 内敌人便爆炸，对周围造成 2 倍法力上限伤害。转职后召唤 5 个，冷却 5 秒。",
      cast: c => {
        const count = c.job ? 5 : 3;
        if (c.job) { c.mark("job"); }
        for (let i = 0; i < count; i++) {
          const p = c.toward(c.o, Vector(c.o.x + 1, c.o.y, c.o.z), 180, 360 * i / count);
          const u = c.summon(p, 20, 10, 220, "spider");
          mine(c, u, 0.25, 20, false);
        }
      },
    },
    {
      mode: "point", range: 700, radius: 265, cd: 7, mana: 150, icon: "techies_land_mines",
      desc: "埋下蘑菇陷阱，1 秒后隐形，持续 5 分钟。敌人踏入 140 内触发毒雾，使周围敌人减速 50%，每秒造成 1 倍法力上限伤害，持续 3 秒。",
      cast: c => {
        const u = c.summon(c.p, 300, 0, 150, "ward");
        if (u === c.h) return;
        c.buff(u, 300, { root: true, disarm: true }, "planted");
        followers(c).push(u);
        mine(c, u, 1, 300, true);
      },
      death: c => { for (const u of followers(c)) consume(c, u); },
    },
  ],

  // 战神
  O00H: [
    {
      mode: "point", range: 750, radius: 430, cd: 13, mana: 10, icon: "earthshaker_echo_slam",
      desc: "跃向目标区域，横扫半径 430 内所有敌人，造成 3 倍力量伤害并击晕 2.5 秒。转职后对英雄追加其力量 70% 的伤害。",
      cast: c => { c.move(c.h, c.p); warStrike(c, c.pos(c.h), 430, 3, true); },
    },
    {
      mode: "passive", radius: 335, icon: "sven_great_cleave",
      desc: "每次攻击对目标周围 350 内的其他敌人溅射 50% 攻击力的物理伤害，转职后提高至 125%。",
      hit: c => {
        cleave(c, (c.job ? 1.25 : 0.5) * c.ad, 350);
        if (c.job) c.mark("job");
      },
    },
    {
      mode: "passive", radius: 360, icon: "sven_warcry",
      desc: "攻击时有 15% 加敏捷除以 60 的概率威慑，获得 15 点护甲 4 秒，对周围造成 2.5 倍力量物理伤害。转职后对英雄追加其力量 70% 的伤害。",
      hit: c => {
        if (!c.chance(15 + c.h.GetAgility() / 60)) return;
        c.buff(c.h, 4, { armor: 15 });
        warStrike(c, c.o, 360, 2.5, false);
      },
    },
    {
      mode: "self", cd: 40, mana: 50, icon: "sven_gods_strength",
      desc: "6 秒内提升 100 攻速，免疫物理伤害，将来袭的魔法伤害转化为治疗。",
      cast: c => {
        c.s.war = c.now + 6;
        c.buff(c.h, 6, { speed: 100 });
      },
      block: c => {
        if (!active(c, "war")) return 0;
        if (c.isMagical) c.heal(c.h, c.amount);
        return c.isPhysical || c.isMagical ? c.amount : 0;
      },
    },
  ],

  // 舞姬
  O00G: [
    {
      mode: "self", radius: 700, cd: 14, mana: 20, icon: "wisp_tether",
      desc: "链接周围至多 10 名友方英雄 8 秒。成员受到的伤害降低 35%，其余损失每 0.25 秒由存活成员均摊，分担伤害不致死。0.5 秒后，仍被链接的英雄打怪经验提高 35%，持续 8 秒，重复生效只刷新时间。转职后链接期间各增加 20000 生命上限。",
      cast: c => {
        const list = c.allies(c.o, 700).slice(0, 10);
        for (const u of list) c.buff(u, 8, { incoming: -35, health: c.job ? 20000 : 0 }, "soulLink");
        // J18241–18283 在施法半秒后检查链接，经验加成从此时起独立持续 8 秒。
        c.later(0.5, () => {
          const until = GameRules.GetGameTime() + 8;
          for (const u of list) {
            if (!c.alive(u) || u.GetTeamNumber() !== c.h.GetTeamNumber()) continue;
            const linked = (u.FindAllModifiersByName("modifier_wtd_effect") as Effect[]).some(
              m => m.key === "soulLink" && m.GetCaster() === c.h && m.GetAbility() === c.a);
            if (linked) (u as Actor).wtdSoulLinkXpUntil = until;
          }
        });
        if (c.job && list.length > 0) c.mark("job");
        c.fx(c.o, 700, "heal");
        share(c, list, true);
      },
    },
    {
      mode: "point", range: 680, radius: 450, cd: 13, mana: 40, icon: "warlock_fatal_bonds",
      desc: "链接区域内至多 10 名敌人 8 秒。每名成员每 0.25 秒损失生命的 150% 化为魔法伤害，平均传给其余成员。",
      cast: c => { c.fx(c.p, 450, "dark"); share(c, c.enemies(c.p, 450).slice(0, 10), false); },
    },
    {
      mode: "passive", icon: "enchantress_untouchable",
      desc: "受击时有 30% 概率使攻击者输出降低 70%，持续 2 秒。转职后概率升至 60%。",
      hurt: c => {
        if (!c.chance(c.job ? 60 : 30)) return;
        c.buff(c.t, 2, { outgoing: -70 });
        if (c.job) c.mark("job");
      },
    },
    {
      mode: "passive", icon: "enchantress_enchant",
      desc: "受击时对攻击者造成其 6% 至 30% 最大生命伤害，距离越近伤害越高。强敌效果衰减。",
      hurt: c => { drain(c, c.t, 0.3 - 0.24 * Math.min(1, c.dist(c.o, c.p) / 720)); },
    },
  ],

  // 白雪公主
  E00N: [
    {
      mode: "enemy", range: 485, cd: 12, mana: 10, icon: "skeleton_king_hellfire_blast",
      desc: "击晕目标 2 秒，造成 3 倍力量伤害并回复自身 30% 最大生命。转职后另削减 4000 护甲 2 秒。攻击有 3% 概率斩杀普通小兵并永久增加 1 力量，未转生时累计上限为等级。",
      cast: c => {
        c.buff(c.t, 2, { stun: true, armor: c.job ? -4000 : 0 });
        c.hit(c.t, c.h.GetStrength() * 3);
        percent(c, 0.3);
        if (c.job) c.mark("job");
      },
      hit: c => {
        if (!c.alive(c.t) || !c.t.IsCreep() || major(c.t) || !c.chance(3)) return;
        c.t.Kill(c.a, c.h);
        if (c.alive(c.t)) return;
        c.fx(c.p, 160, "ice");
        c.mark("combo", 3);
        if (c.rebirth > 0 || (c.perm.trophies ?? 0) < c.h.GetLevel()) {
          c.perm.trophies = (c.perm.trophies ?? 0) + 1;
          c.h.ModifyStrength(1);
          if (c.rebirth > 0) c.mark("rebirth");
        }
      },
    },
    {
      mode: "passive", icon: "leoric_lifesteal_aura",
      desc: "普攻附带 35% 分裂和 20% 吸血。攻击英雄还会汲取其 1% 全属性，持续 30 秒。",
      hit: c => {
        cleave(c, c.ad * 0.35);
        c.heal(c.h, c.amount * 0.2);
        c.mark("combo");
        if (!c.alive(c.t) || !c.t.IsRealHero() || c.t.IsIllusion()) return;
        const victim = c.t as CDOTA_BaseNPC_Hero;
        const str = Math.floor(victim.GetStrength() * 0.01);
        const agi = Math.floor(victim.GetAgility() * 0.01);
        const int = Math.floor(victim.GetIntellect(false) * 0.01);
        if (str + agi + int <= 0) return;
        const key = DoUniqueString("snow");
        c.buff(c.h, 30, { str, agi, int }, key);
        c.buff(victim, 30, { str: -str, agi: -agi, int: -int }, key);
      },
    },
    {
      mode: "self", cd: 15, mana: 30, radius: 425, icon: "naga_siren_song_of_the_siren",
      desc: "奏响战歌，对半径 425 内敌人造成 5 倍全属性的魔法伤害。转职后提升等于全属性之和的攻击力，持续 6 秒。",
      cast: c => {
        const amount = total(c);
        c.fx(c.o, 425, "ice");
        c.aoe(c.o, 425, 5 * amount);
        if (c.job) { c.buff(c.h, 6, { attack: amount }); c.mark("job"); }
      },
    },
    {
      mode: "passive", icon: "phantom_assassin_coup_de_grace",
      desc: "每次攻击分别有 10% 概率造成 2、4、8 倍暴击。多段同时触发时取最高倍率。",
      hit: c => {
        const low = c.chance(10), mid = c.chance(10), high = c.chance(10);
        const n = high ? 8 : mid ? 4 : low ? 2 : 1;
        if (n > 1 && c.alive(c.t)) {
          c.hit(c.t, (n - 1) * c.ad, "physical");
          c.mark("combo", 2);
        }
      },
    },
  ],

  // 城管
  H016: [
    {
      mode: "enemy", range: 640, radius: 275, cd: 13, mana: 15, icon: "sven_storm_bolt",
      desc: "投锤造成 4 倍敏捷范围伤害并眩晕 2 秒。普攻有 20% 概率追加 2 倍敏捷伤害，装备生效中的双手武器时改为 375 范围伤害。",
      cast: c => { slam(c, c.p, 275, c.h.GetAgility() * 4, 2); c.mark("combo"); },
      hit: c => {
        // 以该次攻击前的生命判定，避免这次吸血让后续追加攻击失去暴击。
        c.s.enforce = c.h.GetHealthPercent() <= 40 ? 1 : 0;
        if (!c.chance(20)) return;
        const damage = 2 * c.h.GetAgility();
        if (twoHanded(c)) {
          c.fx(c.p, 375, "earth");
          c.aoe(c.p, 375, damage);
        } else c.hit(c.t, damage);
        c.mark("combo");
      },
    },
    {
      mode: "passive", icon: "huskar_berserkers_blood",
      desc: "生命不超过 40% 时，普攻造成 2.3 倍暴击并额外吸血 20%。转职后另加 500 护甲和目标最大生命 4% 的伤害。",
      tick: c => {
        if (!c.job || c.h.GetHealthPercent() > 40) return;
        c.buff(c.h, 0.35, { armor: 500 }, "enforcement");
        c.mark("job");
      },
      hit: c => {
        if (c.s.enforce !== 1) return;
        if (c.job && c.alive(c.t)) {
          c.hit(c.t, c.t.GetMaxHealth() * 0.04);
          c.mark("job");
        }
        c.heal(c.h, (c.amount + c.hit(c.t, c.ad * 1.3, "physical")) * 0.2);
      },
    },
    {
      mode: "passive", icon: "monkey_king_boundless_strike",
      desc: "普攻有 20% 概率额外打出两击，生命低于 40% 时额外两击也获得 2.3 倍暴击并波及邻近敌人。",
      hit: c => {
        if (!c.chance(20)) return;
        if (c.s.enforce === 1) {
          c.fx(c.p, 280, "earth");
          for (let i = 0; i < 2; i++) c.aoe(c.p, 280, c.ad * 2.3, "physical");
          c.mark("combo", 3);
        } else for (let i = 0; i < 2; i++) c.hit(c.t, c.ad, "physical");
      },
    },
    {
      mode: "passive", icon: "legion_commander_duel",
      desc: "获得等于 2% 最大生命加 40%（三属性之和 + 最大法力）的额外攻击力。普攻附带 40% 吸血。",
      tick: c => c.buff(c.h, 0.6, { attack: 0.02 * c.h.GetMaxHealth() + 0.4 * (total(c) + c.h.GetMaxMana()) }),
      hit: c => { c.heal(c.h, c.amount * 0.4); c.mark("combo", 2); },
    },
  ],

  // 吉尔加美什
  E00X: [
    {
      mode: "point", range: 810, radius: 360, cd: 10, mana: 15, icon: "skywrath_mage_mystic_flare",
      desc: "锁定目标区域的敌人，0.4 秒后各造成 4 倍敏捷伤害并触发一层天之锁。转职后 Q、W、R 分别有 35%、25%、15% 概率触发三、四、五倍伤害。",
      cast: c => {
        const targets = c.enemies(c.p, 360);
        c.fx(c.p, 360, "light");
        c.later(0.4, () => {
          const multiple = ea(c);
          for (const u of targets) {
            if (!c.alive(u)) continue;
            c.fx(c.pos(u), 110, "light");
            chains(c, u, 1, multiple);
            c.hit(u, c.h.GetAgility() * 4 * multiple);
          }
        });
      },
    },
    {
      mode: "point", range: 940, radius: 140, cd: 12, mana: 25, icon: "ember_spirit_searing_chains",
      desc: "直线锁敌 2 秒，造成 5 倍敏捷伤害并叠 2 层锁链。普攻叠 1 层。每层扣除目标 1% 当前生命，持续 6 秒，最多 10 层。",
      cast: c => {
        const multiple = ea(c);
        for (const u of c.line(c.o, c.toward(c.o, c.p, 940), 140)) {
          c.buff(u, 2, { root: true });
          chains(c, u, 2, multiple);
          c.hit(u, c.h.GetAgility() * 5 * multiple);
        }
      },
      hit: c => chains(c, c.t, 1),
    },
    {
      mode: "point", range: 800, radius: 250, cd: 24, mana: 35, icon: "antimage_blink",
      desc: "瞬移到目标点，攻击力额外增加 5 倍敏捷，致盲周围 250 内敌人，持续 2 秒。常驻增加 400 射程。",
      stats: { range: 400 },
      growth: c => c.mark("combo", 2),
      cast: c => {
        c.move(c.h, c.p);
        c.buff(c.h, 2, { attack: c.h.GetAgility() * 5 });
        for (const u of c.enemies(c.pos(c.h), 250)) c.buff(u, 2, { miss: 100 });
      },
    },
    {
      mode: "point", range: 1100, radius: 245, cd: 30, mana: 60, icon: "lina_laguna_blade",
      desc: "撕裂前方 1100 距离的空间。每隔 0.3 秒引爆一道裂隙，共三次，每次造成 4 倍敏捷伤害。",
      cast: c => {
        const multiple = ea(c);
        c.repeat(3, 0.3, i => {
          c.fx(c.toward(c.o, c.p, 340 * i), 245, "dark");
          for (const u of c.line(c.o, c.toward(c.o, c.p, 1100), 245)) c.hit(u, c.h.GetAgility() * 4 * multiple);
        });
      },
    },
  ],

  // 妖精公主
  H01G: [
    {
      mode: "passive", icon: "drow_ranger_marksmanship",
      desc: "普攻有 20% 概率击退目标 250 距离并附加 3 倍敏捷纯粹伤害，强敌不被击退。转职后吸血 50%，触发概率升至 35%，命中时提升 10% 敏捷 3 秒。",
      hit: c => {
        if (c.job) c.heal(c.h, c.amount * 0.5);
        if (!c.chance(c.job ? 35 : 20)) return;
        const agi = c.h.GetAgility();
        if (!major(c.t)) c.move(c.t, c.toward(c.p, c.o, -250));
        c.hit(c.t, 3 * agi, "pure");
        if (c.job) {
          const v = Math.floor((agi - (c.s.silver ?? 0)) * 0.1);
          c.s.silver = (c.s.silver ?? 0) + v;
          c.buff(c.h, 3, { agi: v }, DoUniqueString("silver"));
          c.later(3, () => { c.s.silver -= v; });
          c.mark("job");
        }
      },
    },
    {
      mode: "point", range: 790, cd: 20, mana: 20, icon: "windrunner_windrun",
      desc: "瞬移后 10 秒普攻追加 50% 敏捷伤害。对同一目标每第 5 次普攻，额外打出 4 倍普攻实伤及目标 8% 最大生命伤害。",
      cast: c => { c.move(c.h, c.p); c.s.ambush = c.now + 10; },
      hit: c => {
        if (active(c, "ambush")) c.hit(c.t, c.h.GetAgility() * 0.5);
        if (!c.alive(c.t)) return;
        const mark = markOn(c, c.t);
        mark.arrows = (mark.arrows + 1) % 5;
        if (mark.arrows !== 0) return;
        c.fx(c.p, 180, "light");
        c.hit(c.t, 4 * c.amount + c.t.GetMaxHealth() * 0.08);
        c.mark("combo");
      },
    },
    {
      mode: "self", cd: 26, mana: 40, icon: "windrunner_focusfire",
      desc: "恢复 50% 最大生命，增加 75% 敏捷和 45% 护甲 15 秒。被动限制单次受伤不超过 25% 最大生命。",
      cast: c => {
        percent(c, 0.5);
        c.buff(c.h, 15, { agi: 0.75 * c.h.GetAgility(), armor: Math.max(0, 0.45 * c.h.GetPhysicalArmorValue(false)) });
      },
      block: c => {
        const blocked = Math.max(0, c.amount - 0.25 * c.h.GetMaxHealth());
        if (blocked > 0) c.mark("combo", 2);
        return blocked;
      },
    },
    {
      mode: "enemy", range: 795, cd: 30, mana: 0, icon: "mirana_arrow",
      desc: "吸取目标 35% 最大生命，每吸取 8 点增加 1 攻击力，持续 15 秒。转职后同时增加生命上限，吸取量达到 15000 后按 15000 一档取整，最多 60000。",
      cast: c => {
        const value = 0.35 * c.t.GetMaxHealth();
        const hp = value < 15000 ? value : Math.min(60000, Math.floor(value / 15000) * 15000);
        c.hit(c.t, value);
        c.buff(c.h, 15, { attack: Math.floor(value / 8), health: c.job ? hp : 0 });
        if (c.job) c.mark("job");
      },
    },
  ],

  // 绿巨人
  N01O: [
    {
      mode: "enemy", range: 675, radius: 245, cd: 14, mana: 10, icon: "tiny_toss",
      desc: "跃击目标区域，造成 3 倍力量伤害和 2 秒眩晕，对主目标连续打出五拳，转职后七拳。普通攻击有 20% 概率击晕 0.7 秒并附加 1.65 倍力量伤害。",
      cast: c => {
        c.move(c.h, c.p);
        slam(c, c.p, 245, c.h.GetStrength() * 3, 2);
        c.repeat(c.job ? 7 : 5, 0.18, i => {
          if (!c.alive(c.t)) return;
          c.fx(c.pos(c.t), 105, "earth");
          c.hit(c.t, c.ad, "physical");
          if (i > 5) c.mark("job");
        });
      },
      hit: c => {
        if (!c.chance(20)) return;
        c.buff(c.t, 0.7, { stun: true });
        c.hit(c.t, c.h.GetStrength() * 1.65, "physical");
        c.mark("combo");
      },
    },
    {
      mode: "passive", icon: "tidehunter_kraken_shell",
      desc: "普攻有 20% 概率附加 2 倍攻击力伤害，回复实伤的 20%。单次受伤不超过 25% 最大生命。",
      hit: c => { if (c.chance(20)) c.heal(c.h, c.hit(c.t, c.ad * 2, "physical") * 0.2); },
      block: c => Math.max(0, c.amount - 0.25 * c.h.GetMaxHealth()),
    },
    {
      mode: "passive", radius: 400, icon: "centaur_hoof_stomp",
      desc: "每攻击 8 次重砸地面，对周围敌人造成 5 倍力量物理伤害和 2 秒眩晕。转职后额外造成目标 15% 最大生命的伤害。",
      hit: c => {
        if (!every(c, "smash", 8)) return;
        c.fx(c.o, 400, "earth");
        for (const u of c.enemies(c.o, 400)) {
          c.buff(u, 2, { stun: true });
          c.hit(u, 5 * c.h.GetStrength() + (c.job ? u.GetMaxHealth() * 0.15 : 0), "physical");
          if (c.job) c.mark("job");
        }
      },
    },
    {
      mode: "self", cd: 40, mana: 70, icon: "tiny_grow",
      desc: "获得 180% 额外力量和无敌状态，持续 9 秒。常驻每秒恢复 2% 最大生命。",
      cast: c => c.buff(c.h, 9, { str: c.h.GetStrength() * 1.8, invulnerable: true }),
      tick: c => { if (pulse(c, "hulk", 1)) { percent(c, 0.02); c.mark("combo", 2); } },
    },
  ],

  // 魔枪士
  E010: [
    {
      mode: "enemy", range: 680, radius: 325, cd: 13, mana: 10, icon: "mars_spear",
      desc: "突刺主目标，造成 5 倍攻击力伤害，周围敌人受到 3 倍攻击力伤害并被推开 200 距离。全部眩晕 2 秒，强敌免疫位移。",
      cast: c => {
        c.move(c.h, c.p);
        c.fx(c.p, 325, "earth");
        for (const u of c.enemies(c.p, 325)) {
          if (u !== c.t && !major(u)) c.move(u, c.toward(c.pos(u), c.p, -200));
          c.buff(u, 2, { stun: true });
          c.hit(u, (u === c.t ? 5 : 3) * c.ad * (active(c, "mad") ? 2 : 1), "physical");
        }
      },
    },
    {
      mode: "passive", icon: "slardar_bash",
      desc: "普攻有 15% 概率击晕目标 1 秒并造成双倍伤害，转职后升至 4 倍。转职后每第三击追加目标 10% 最大生命的纯粹伤害，并回复实伤的一半。",
      hit: c => {
        if (c.job && every(c, "dragonfly", 3) && c.alive(c.t)) {
          c.fx(c.p, 160, "light");
          c.heal(c.h, c.hit(c.t, c.t.GetMaxHealth() * 0.1, "pure") / 2);
          c.mark("job");
        }
        if (!c.chance(15 + (c.s.lancerW ?? 0))) return;
        c.buff(c.t, 1, { stun: true });
        c.hit(c.t, c.ad * (c.job ? 3 : 1), "physical");
        if (c.job) c.mark("job");
      },
    },
    {
      mode: "passive", radius: 425, icon: "oracle_fortunes_end",
      desc: "普攻有 12.5% 概率驱散周围敌人的增益并造成 4.25 倍敏捷伤害。转职后对英雄加上目标敏捷值的伤害。此技能每击杀一名敌人有 50% 概率永久增加 1 敏捷。",
      hit: c => {
        if (!c.chance(12.5 + (c.s.lancerE ?? 0))) return;
        c.fx(c.o, 425, "light");
        for (const u of c.enemies(c.o, 425)) {
          u.Purge(true, false, false, false, false);
          const extra = c.job && u.IsHero() ? (u as CDOTA_BaseNPC_Hero).GetAgility() : 0;
          c.hit(u, c.h.GetAgility() * (active(c, "mad") ? 8.5 : 4.25) + extra);
          if (extra > 0) c.mark("job");
          if (!c.alive(u) && c.chance(50)) c.h.ModifyAgility(1);
        }
      },
    },
    {
      mode: "self", cd: 40, mana: 50, icon: "troll_warlord_battle_trance",
      desc: "狂热 7 秒，获得 500 攻速和 100% 移速，破阵及幸运伤害翻倍。每次受伤后 2 秒，若仍存活则恢复所受伤害。",
      cast: c => {
        c.s.mad = c.now + 7;
        c.buff(c.h, 7, { speed: 500, move: 100 });
      },
      block: c => {
        if (active(c, "mad")) c.later(2, () => c.heal(c.h, c.amount));
        return 0;
      },
    },
  ],

  // 白玉京
  H01H: [
    {
      mode: "enemy", range: 740, cd: 11, mana: 10, icon: "juggernaut_omni_slash",
      desc: "冲向一个敌人，造成 5 倍攻击力物理伤害并眩晕 2 秒。",
      cast: c => {
        c.move(c.h, c.p);
        c.buff(c.t, 2, { stun: true });
        c.hit(c.t, c.ad * 5, "physical");
      },
    },
    {
      mode: "point", range: 970, radius: 135, cd: 9, mana: 25, icon: "magnataur_shockwave",
      desc: "向前发出 970 距离的剑气，造成 6 倍敏捷魔法伤害。每次普攻也有 10% 概率释放。",
      cast: c => windBlade(c),
      hit: c => {
        if (c.chance(10)) { windBlade(c); c.mark("combo", 2); }
        if (c.job && c.alive(c.t) && c.chance(35)) {
          c.buff(c.t, 0.5, { stun: true }, "wuWei");
          c.hit(c.t, c.h.GetAgility() * 2);
          c.fx(c.p, 155, "storm");
          c.mark("job");
        }
      },
    },
    {
      mode: "self", cd: 18, mana: 40, icon: "pangolier_swashbuckle",
      desc: "御剑飞行 10 秒，获得 35% 移速，攻击力每秒增加施放时的 35%，结束时全部消失。",
      cast: c => {
        c.buff(c.h, 10, { flying: true, move: 35 });
        c.repeat(9, 1, i => c.buff(c.h, 10 - i, { attack: c.ad * i * 0.35 }, "flyingSword"));
      },
    },
    {
      mode: "self", cd: 35, mana: 50, icon: "juggernaut_blade_dance", stats: { speed: 100 },
      desc: "7 秒内魔法免疫并必定 5 倍暴击。常驻增加 100 攻速，33% 概率格挡一次伤害，攻击有 8% 概率造成 8 倍暴击。转职后普攻有 35% 概率眩晕 0.5 秒并追加 2 倍敏捷伤害。",
      cast: c => { c.s.sword = c.now + 7; c.buff(c.h, 7, { immune: true }); },
      hit: c => {
        const extra = c.chance(8) ? 7 : active(c, "sword") ? 4 : 0;
        if (extra > 0) c.hit(c.t, extra * c.ad, "physical");
        if (extra === 7) c.mark("combo");
      },
      block: c => {
        if (!c.chance(33)) return 0;
        c.mark("combo");
        return c.amount;
      },
    },
  ],

  // 谏山黄泉
  N01P: [
    {
      mode: "point", range: 940, radius: 180, cd: 10, mana: 15, icon: "beastmaster_primal_roar",
      desc: "向前方 940 距离释放咆哮波，造成 4 倍敏捷伤害。咆哮波与普攻均附带 10% 吸血。",
      cast: c => {
        c.fx(c.toward(c.o, c.p, 470), 310, "dark");
        for (const u of c.line(c.o, c.toward(c.o, c.p, 940), 180)) {
          c.heal(c.h, c.hit(u, c.h.GetAgility() * 4) * 0.1);
          c.mark("combo", 2);
        }
      },
      hit: c => { c.heal(c.h, c.amount * 0.1); c.mark("combo", 2); },
    },
    {
      mode: "passive", icon: "phantom_assassin_stifling_dagger",
      desc: "获得 100 额外攻击力。普攻致残目标，削减 10 护甲和 35% 命中率 3 秒。",
      stats: { attack: 100 },
      hit: c => c.buff(c.t, 3, { armor: -10, miss: 35 }),
    },
    {
      mode: "point", range: 690, radius: 375, cd: 6, mana: 50, icon: "phantom_assassin_phantom_strike",
      desc: "瞬移到目标区域造成 5 倍敏捷伤害，3 秒内下一击必定 5 倍暴击。转职后暴击升至 10 倍并眩晕 2.5 秒。常驻 37% 闪避。",
      stats: { evasion: 37 },
      growth: c => c.mark("combo"),
      cast: c => {
        c.move(c.h, c.p);
        c.fx(c.pos(c.h), 375, "dark");
        c.aoe(c.pos(c.h), 375, c.h.GetAgility() * 5);
        c.s.butterfly = c.now + 3;
      },
      hit: c => {
        const flutter = active(c, "butterfly");
        if (!flutter && !active(c, "evil")) return;
        if (c.job && flutter) {
          c.buff(c.t, 2.5, { stun: true }, "flutter");
          c.fx(c.p, 175, "dark");
        }
        c.hit(c.t, c.ad * (c.job ? 9 : 4), "physical");
        if (c.job) c.mark("job");
        c.s.butterfly = -1000;
      },
      death: c => { c.s.butterfly = -1000; },
    },
    {
      mode: "self", cd: 40, mana: 75, icon: "terrorblade_metamorphosis",
      desc: "化为恶灵 10 秒，提升 100 攻速、100% 移速，生命回复翻倍，每次普攻获得 5 倍暴击。转职后暴击升至 10 倍。",
      cast: c => {
        c.s.evil = c.now + 10;
        c.buff(c.h, 10, { speed: 100, move: 100, regen: Math.max(10, c.h.GetHealthRegen()) });
      },
    },
  ],
};

function warStrike(c: Ctx, center: P, radius: number, factor: number, stun: boolean): void {
  c.fx(center, radius, "earth");
  for (const u of c.enemies(center, radius)) {
    if (stun) c.buff(u, 2.5, { stun: true });
    const extra = c.job && u.IsHero() ? (u as CDOTA_BaseNPC_Hero).GetStrength() * 0.7 : 0;
    c.hit(u, c.h.GetStrength() * factor + extra, "physical");
    if (extra > 0) c.mark("job");
  }
}

function wolfStage(this: void, c: Ctx): void {
  const low = Math.min(c.h.GetStrength(), c.h.GetAgility(), c.h.GetIntellect(false));
  const rank = Math.min(5, 1 + Math.floor(Math.max(0, low) / 100));
  if (c.s.wolfStage === rank) return;
  c.s.wolfStage = rank;
  const bonus = 20 * rank;
  c.buff(c.h, -1, { str: bonus, agi: bonus, int: bonus }, "wolfBlood");
  c.mark("combo");
  c.fx(c.o, 90 + rank * 25, "blood");
}

function balanced(c: Ctx): boolean {
  const str = Math.floor(c.h.GetStrength());
  return str === Math.floor(c.h.GetAgility()) && str === Math.floor(c.h.GetIntellect(false));
}

function scorch(c: Ctx): void {
  c.fx(c.o, 450, "fire");
  c.aoe(c.o, 450, 1.5 * (c.h.GetStrength() + c.h.GetAgility()));
}

function fist(c: Ctx): boolean {
  return c.chance(active(c, "faith") ? 50 : 20);
}

function mine(c: Ctx, u: U, delay: number, ttl: number, poison: boolean): void {
  if (u === c.h || !c.alive(u)) return;
  const expires = c.now + ttl;
  const watch = () => {
    if (!c.alive(u) || GameRules.GetGameTime() >= expires) return;
    const point = c.pos(u);
    if (c.enemies(point, 140).length === 0) {
      c.later(0.25, watch);
      return;
    }
    c.fx(point, 265, poison ? "dark" : "fire");
    consume(c, u);
    if (!poison) {
      c.aoe(point, 240, c.sp * 2);
      return;
    }
    for (const enemy of c.enemies(point, 265)) {
      c.buff(enemy, 3, { move: -50 });
      c.repeat(3, 1, () => { if (c.alive(enemy)) c.hit(enemy, c.sp); });
    }
  };
  c.later(delay, () => {
    if (poison && c.alive(u)) c.buff(u, ttl - delay, { invisible: true }, "hidden");
    watch();
  });
}

// 按受击单位累计已经由锁链分摊的实伤。多名舞姬同时链接时，
// 各自只传播初始伤害，避免把另一条锁链的伤害再次放大。
const sharedLoss = new WeakMap<U, number>();
function share(c: Ctx, units: U[], friendly: boolean): void {
  if (units.length < 2) return;
  const hp = units.map(u => u.GetHealth());
  const distributed = units.map(u => sharedLoss.get(u) ?? 0);
  c.repeat(32, 0.25, () => {
    let count = 0;
    let loss = 0;
    const lost = units.map((u, i) => {
      if (!c.alive(u) || hp[i] === 0) {
        hp[i] = 0;
        return 0;
      }
      count++;
      const extra = (sharedLoss.get(u) ?? 0) - distributed[i];
      const delta = Math.max(0, hp[i] - u.GetHealth() - extra);
      loss += delta;
      return delta;
    });
    if (count < 2) return;
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (hp[i] === 0 || !c.alive(u)) continue;
      const before = u.GetHealth();
      if (friendly) {
        const change = lost[i] - loss / count;
        if (change > 0) c.heal(u, change);
        else if (change < 0) u.SetHealth(Math.max(1, u.GetHealth() + Math.ceil(change)));
      } else if (loss > lost[i]) {
        c.hit(u, (loss - lost[i]) * 1.5 / (count - 1));
      }
      if (c.alive(u) && before > u.GetHealth()) {
        sharedLoss.set(u, (sharedLoss.get(u) ?? 0) + before - u.GetHealth());
      }
    }
    for (let i = 0; i < units.length; i++) {
      if (hp[i] !== 0) hp[i] = c.alive(units[i]) ? units[i].GetHealth() : 0;
      distributed[i] = sharedLoss.get(units[i]) ?? 0;
    }
  });
}
