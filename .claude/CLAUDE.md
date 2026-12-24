# World Tree Delusion 项目约定

## 游戏边界

- 1–4 人合作 PvE。单人能完成必要交互，四人同队。人数上限涉及 `game/addoninfo.txt` 和 `src/vscripts/addon_game_mode.ts`，修改后一起检查。测试地图 `dota` 仅用于开发。
- 服务端维护战斗、任务与奖励状态。区分玩家、英雄实体和召唤物，避免多人触发重复推进。涉及人数的改动至少推演 1 人、4 人和中途掉线。
- 从 War3 风格 RPG 提炼玩法，使用原创内容或有权使用的素材。复活、难度缩放、掉落归属和跨局存档按后续设计决定。示例数值只用于验证。

## 文件与验证

- 开发指引按根目录 [AGENTS.md](../AGENTS.md) 选择。使用中文交流和编写项目说明，代码标识符使用英文。
- 修改 `src/vscripts` 下的 TypeScript，在 `game/scripts/npc` 维护单位、技能、物品 KV，在 `game/resource` 维护中英文文本。Hammer 地图源文件放在 `content/maps`。
- `npm run check` 检查技能并编译 Lua。生成文件在 `game/scripts/vscripts`，从源码修复问题。KV、地形和联机行为单独验收，报告实际运行过的步骤。
- `npm run dota:check` 只读检查。要接入本地游戏时再运行 `npm run dota:link`，保留已有插件、目录和链接。开发检查不包含发布到 Steam。
- 公开仓库只提交项目所需源文件。保留第三方来源和授权信息，避免上传游戏提取文件、私有配置或本机目录链接。
