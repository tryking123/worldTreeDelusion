# World Tree Delusion 开发入口

这是面向 1–4 人同队 PvE 的 Dota 2 游廊 RPG。开始工作时先读 [项目约定](.claude/CLAUDE.md)，再根据任务读取下表的技能正文。设计问题先给设计，用户要求实现时再落到代码和验证。

| 要做的事 | 项目技能 |
| --- | --- |
| 从 War3 风格的通用机制设计原创玩法、拆分第一个可玩目标 | [rpg-design](.claude/skills/rpg-design/SKILL.md) |
| 规划 Hammer 地形、出生点、触发区和实体命名 | [dota-map](.claude/skills/dota-map/SKILL.md) |
| 开发波次、怪物行为、Boss 转阶段和重试 | [rpg-encounter](.claude/skills/rpg-encounter/SKILL.md) |
| 设计任务、成长、掉落资格和防重复结算 | [rpg-progression](.claude/skills/rpg-progression/SKILL.md) |
| 开发英雄或怪物技能及 Modifier | [custom-ability](.claude/skills/custom-ability/SKILL.md) |
| 开发物品、装备效果和合成 | [custom-item](.claude/skills/custom-item/SKILL.md) |
| 查询引擎 API、事件载荷和枚举 | [dota-docs-lookup](.claude/skills/dota-docs-lookup/SKILL.md) |
| 检查本地环境、启动地图、验证单人和联机行为 | [dota-live-test](.claude/skills/dota-live-test/SKILL.md) |

技能正文只维护在 `.claude/skills/<name>/SKILL.md`。Claude Code 直接读取，Codex 通过 `npm run skills:link` 接入 `.agents/skills`。若当前会话尚未刷新，直接读取表中对应文件。增加或移除技能时同步此表，运行 `npm run skills:check`。
