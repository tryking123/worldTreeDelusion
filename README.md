# World Tree Delusion

一张为 **1–4 人合作 PvE** 设计的 Dota 2 游廊 RPG 地图，从 War3 风格 RPG 中汲取玩法灵感。项目使用 TypeScript 编写服务端逻辑，编译为 Lua。

**当前进度**　已制作[八章分卷地形](docs/design/README.md)和[首批四名英雄设计](docs/design/heroes.md)。从[东卷](docs/design/east.svg)常山开局，前五章同图。[西卷](docs/design/west.svg)容纳第六至八章。两图水平距离均为原坐标距离的 1.55 倍。当前供查看地形，剧情、特殊通行、战斗和跨局存档尚未接入。

## 本地开发

使用 Node.js 24。仅检查脚本和开发技能时无需安装 Dota 2。

```powershell
git clone https://github.com/tryking123/worldTreeDelusion.git
cd worldTreeDelusion
npm ci --ignore-scripts
npm run skills:link
npm run check
```

`npm run check` 校验技能清单并编译脚本。持续开发时运行 `npm run dev` 监听 TypeScript 变更。安装依赖和编译都不会修改 Steam 目录。

## 使用开发助手

Codex 和 Claude Code 共用 [8 个项目技能](AGENTS.md)。在 Codex 中用 `$技能名`，在 Claude Code 中用 `/技能名`，也可以直接描述任务。以下是可以直接使用的提示词。

- `$rpg-design 设计一个单人能独立完成、四人可分工的首个关卡，先给玩法和验收条件。`
- `$rpg-encounter 设计两批分时刷怪，处理第一批提前清空和中途重试。`
- `$rpg-progression 检查四人同时击败 Boss 后，怎样让每位符合条件的玩家只领一次奖励。`

技能源文件位于 `.claude/skills`，`npm run skills:link` 在本机创建 `.agents/skills` 目录链接。新增技能后同步 [索引](AGENTS.md)，并运行 `npm run skills:check`。

用 `npm run dota:api -- entity_killed` 查看事件字段，或用 `npm run dota:api -- SetCustomGameTeamMaxPlayers` 查看引擎方法签名。查询使用锁定版本的本地声明。

## 在 Workshop Tools 中验证

安装 Dota 2 与 [Workshop Tools](https://developer.valvesoftware.com/wiki/Dota_2_Workshop_Tools)。Windows 默认检查当前用户的 Steam 安装目录。如果游戏位于其他库，先将环境变量 `DOTA2_PATH` 设为该库中 `dota 2 beta` 的完整路径。

```powershell
npm run dota:check
npm run dota:link
npm run build
```

第一条命令只读检查。第二条在游戏的 `game/dota_addons` 和 `content/dota_addons` 下创建名为 `world_tree_delusion` 的目录链接，分别指向仓库的 `game` 与 `content`，遇到冲突会停止。链接建好后，编辑器和仓库直接共用源文件。

在 Workshop Tools 选择 `world_tree_delusion`。首次检出项目或修改地形后，用 Hammer 打开 `maps/wtd_east.vmap` 或 `maps/wtd_west.vmap`，按 F9 进行完整编译。生成的 `game/maps/*.vpk` 仅保留在本地。

首次检出或更新[小地图底图](content/materials/overviews/)后，在 Asset Browser 中重新编译 `materials/overviews/` 下与地图同名的 `.vmat`。生成的材质和纹理位于 `game/materials/overviews/`。在 Hammer 中保留 `Create minimap on load` 为关闭状态，以免自动截图覆盖底图。地图范围改变时，同步更新[小地图坐标](game/resource/overviews/)。

在 VConsole 选择一行执行。第一行从常山开始，第二行直接查看龙之幻境。

```text
dota_launch_custom_game world_tree_delusion wtd_east
dota_launch_custom_game world_tree_delusion wtd_west
```

预期出现 `[world_tree_delusion] Activate`。入口设置天辉 4 个玩家席位，夜魇 0 个。单人开局和四人同队的实测步骤见 [实机验证](.claude/skills/dota-live-test/SKILL.md)。

另保留两张对照图。将命令末尾的地图名改为 `wtd_changshan` 可查看常山 2 倍样图，改为 `world_tree_delusion` 可查看旧版八章全景。旧版含临时通道，核对原图通行关系时请使用东卷和西卷。

## 目录

| 路径 | 用途 |
| --- | --- |
| `src/vscripts/` | 游戏入口与服务端 TypeScript 源码 |
| `src/scripts/` | 技能、API 查询与本地目录链接工具 |
| `game/scripts/npc/` | 单位、技能和物品 KV |
| `game/resource/` | 中文及英文文本 |
| `content/maps/` | Hammer 地图源文件 |
| `game/scripts/vscripts/` | 自动生成的 Lua，本地构建后可见 |

## 参考与许可

工程结构和开发助手接入方式参考 [Windy10v10AI](https://github.com/windy10v10ai/game)。项目独立开发，使用 [ModDota 类型声明](https://github.com/ModDota/TypeScriptDeclarations) 和 [TypeScriptToLua](https://typescripttolua.github.io/)。

源代码采用 [GNU GPL v3](LICENSE)，另有 [Steam 和 Dota 2 创意工坊分发附加许可](LICENSE.EXCEPTIONS.md)。
