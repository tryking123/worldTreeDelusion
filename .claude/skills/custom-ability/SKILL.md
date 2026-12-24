---
name: custom-ability
description: 在 worldTreeDelusion 中设计、实现或排查英雄及怪物的主动技能、被动技能和 Modifier，联调 Dota 2 技能 KV、TypeScript 脚本与说明文本。Boss 何时施法由 rpg-encounter 处理。
---

# 自定义战斗技能

先用一行列出施法者、目标、范围、消耗、施法时点与效果。对多人增益说明同源刷新和不同玩家叠加的规则。范围判定要区分队友、敌方、中立单位和召唤物。

1. 在 `game/scripts/npc/npc_abilities_custom.txt` 的 `DOTAAbilities` 下使用唯一内部名，如 `wtd_root_pulse`。按需要定义 `BaseClass`、`ScriptFile`、行为与特殊值。标明英雄或单位获得该技能的入口。
2. 自定义 Lua 技能用 `ability_lua`。在 `src/vscripts` 找同类脚本或建立最小注册逻辑，按编译后相对 `game/scripts/vscripts` 的路径填写 `ScriptFile`。核对脚本环境中能找到与 KV 同名的类。项目尚无注册工具时，不要直接套用其他项目的装饰器。
3. 用 `npm run dota:api -- GetSpecialValueFor` 等命令核查参数。数值从 KV 读取。结算时复核目标是否仍有效，伤害与治疗由服务端执行。若有持续效果，核对 `LinkLuaModifier`、持续时间、驱散、死亡和结束清理。
4. 按内部名在 `game/resource/addon_schinese.txt` 和 `addon_english.txt` 补名称及提示。运行 `npm run check`，检查生成 Lua 的注册名称、调用方式和路径。

验收时至少选一个正常目标和一个无效目标。延迟技能另测命中前目标死亡。多人增益让两位玩家先后施放，记录实际层数、到期时间与预期差异。区分编译、KV 加载和实机命中结果。
